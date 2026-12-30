import { BASIC_EXPRESSIONS, STATUS_GROUPS, statusKey, supportsBasicSettings } from '../../shared/status-expressions.js';
import { EyeTracker } from '../eyes.js';
import { dragonHairstyle, dragonOutfit, dragonEyeTone } from '../../shared/dragon-gear.js';
import { loadDragonPortrait, tintedDragonPortrait } from '../dragon-portrait.js';
import { paintStatus, paintCodeRain } from '../status-art.js';
import { summonArt, paintSummon } from '../status-summon.js';
import { DURATIONS } from '../../shared/status-cycle.js';
import { t } from '../../shared/i18n.js';

// 为运行时创建的控件保留翻译键，切换语言时与静态表单一起刷新。
const element = (type, key, className) => {
  const node = document.createElement(type);
  if (className) node.className = className;
  if (key) node.dataset.i18n = 'status.' + key;
  return node;
};

// 原画只有没有独立眼睑的服饰需要旧图集。其他画风与桌宠共享当前发型的眼睑、手和服装。
let original;
// 缓存原版眼部与双手图集，所有服饰共享同一次解码。
function originalActions() {
  return original ??= Promise.all(['-prayer-eyes.webp','-prayer-hands.png','-expressions.png'].map(async suffix => {
    const img = new Image();
    img.src = new URL('../../../assets/characters/codex-dragon-girl' + suffix, import.meta.url);
    await img.decode();
    return img;
  })).catch(error => {
    // 素材加载失败后允许用户重试，不能永久缓存失败的 Promise。
    original = undefined;
    throw error;
  });
}

// 读取当前角色草稿对应的发型、服饰、画风和眼部图集。
export async function previewArt(settings = {}) {
  const hair = dragonHairstyle(settings.dragonHairstyleId);
  const asset = new URL('../../../' + hair.image, import.meta.url).href;
  const tone = dragonEyeTone(settings);
  const image = await loadDragonPortrait(asset,dragonOutfit(settings.dragonOutfitId),settings.whiteArtStyle,{tone});
  const portrait = tintedDragonPortrait(image,tone);
  const [eyes, hands, eyeAtlas] = image.actions ? [] : await originalActions();
  return { portrait, asset, closed:image.whiteBlink ?? eyes, clean:image.whiteBlinkClean,
    hands:image.actions?.hands ?? hands, eyeShapes:image.whiteBlinkShape, eyeAtlas,
    atlas:!image.whiteBlink, eyeRow:hair.shortForelock ? 1 : 0 };
}

// 设置预览使用独立时间轴，不向任务线程发送伪造的状态。
export function previewFrame(name, time, closed = true) {
  const start = 0;
  if (name === 'sweat') return { sweat:start, sweatIntensity:Math.min(1,time/2200) };
  if (name === 'think' && time >= DURATIONS.think) return { pose: { name:'idea', start:DURATIONS.think } };
  return { pose: { name, start, closed: closed && (name === 'think' || name === 'command') } };
}

// 整个设置页共用一个预览窗口，关闭或切换角色时作废未完成的解码请求。
function makePreview(getSettings) {
  const dialog = element('dialog', null, 'status-preview');
  const title = element('h3'), canvas = element('canvas'), replay = element('button','preview'), close = element('button','close');
  dialog.setAttribute('aria-labelledby', 'status-preview-title');
  title.id = 'status-preview-title';
  canvas.width = 600;
  canvas.height = 533;
  const layer = document.createElement('canvas');
  layer.width = canvas.width;
  layer.height = canvas.height;
  const c = canvas.getContext('2d');
  const stage = element('div',null,'status-stage');
  stage.append(canvas);
  dialog.append(title, stage, replay, close);
  document.body.append(dialog);
  let timer, selected, prepared, sequence = 0;
  const eyes = new EyeTracker(stage);
  // close 事件异步派发。主动关闭时同步清理，避免误停紧接着打开的下一段动画。
  function cancel() {
    sequence++;
    cancelAnimationFrame(timer);
    eyes.reset();
    if (dialog.open) dialog.close();
  }
  close.onclick = cancel;
  dialog.oncancel = cancel;
  // 思考和敲命令重播时交替展示两种姿势，不影响桌宠本身的随机选择。
  let previewClosed = true;
  replay.onclick = () => show(selected, !previewClosed);
  // 只有最后一次请求可以显示素材或错误信息，旧请求不能覆盖新的角色。
  async function show(name, closed = true) {
    const request = ++sequence;
    selected = name;
    previewClosed = closed;
    title.textContent = t('status.' + name);
    cancelAnimationFrame(timer);
    let art;
    try {
      art = await previewArt(getSettings());
      if (name==='summon') art.helpers = await summonArt(art.portrait.dataset.artStyle || 'original');
      if (BASIC_EXPRESSIONS.includes(name)) await (prepared ??= eyes.prepareSad());
    } catch {
      if (request !== sequence) return;
      prepared = undefined;
      stage.hidden = true;
      title.textContent = t('companion-config.unavailable-preview', { name:t('status.' + name) });
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (request !== sequence) return;
    stage.hidden = false;
    const summoning=name==='summon';
    canvas.width=summoning?672:600;
    canvas.height=summoning?618:533;
    layer.height = canvas.height;
    stage.classList.toggle('summoning',summoning);
    if (!dialog.open) dialog.showModal();
    // 基础反馈复用桌宠的开心和含泪渲染器。预览不触发真实点击、通知或语音。
    if (BASIC_EXPRESSIONS.includes(name)) {
      c.clearRect(0,0,canvas.width,canvas.height);
      c.drawImage(art.portrait,0,0,canvas.width,canvas.height);
      eyes.configure(art.portrait, {
        rect:stage.getBoundingClientRect(), asset:art.asset,
        appearance:{settings:{blinkEnabled:false,eyeTracking:false}},
      }, {scaleX:1,scaleY:1,angle:0,translateX:0,translateY:0});
      eyes.showExpression(name === 'failure' ? 'sad' : 'happy', {source:'preview'});
      return;
    }
    // 思考预览依次展示转圈和灯泡。
    const duration = name === 'think' ? DURATIONS.think + DURATIONS.idea
      : DURATIONS[name] ?? 3000;
    const started = performance.now();
    // 只绘制预览对话框的当前动作，关闭后停止请求画面。
    function draw() {
      const time = Math.min(performance.now() - started, duration - 1);
      const frame = previewFrame(name,time,closed);
      if (summoning) paintSummon(canvas,art.helpers,time,{portrait:art.portrait});
      else {
        paintStatus(layer, frame, time, art);
        if (name === 'command') paintCodeRain(canvas,frame.pose,time,art);
        else c.clearRect(0,0,canvas.width,canvas.height);
        c.drawImage(art.portrait,0,0,canvas.width,canvas.height);
        c.drawImage(layer,0,0);
      }
      if (time < duration - 1 && dialog.open) timer = requestAnimationFrame(draw);
    }
    draw();
  }
  show.cancel = cancel;
  return show;
}

// 沿用外观页的草稿、国际化、保存及重置机制。总开关停用时保留各分项选择。
export function bindStatusSettings(form, getSettings = () => ({ characterId: 'dragon' })) {
  const preview = makePreview(getSettings);
  const list = form.querySelector('#status-options');
  const toggle = form.querySelector('#status-toggle');
  const master = form.elements.expressionsEnabled;
  const circles = form.querySelector('#quota-circles-row');
  const extras = element('fieldset');
  extras.id = 'status-dragon';
  list.append(extras);
  for (const [group, ...names] of [['basic', ...BASIC_EXPRESSIONS], ...STATUS_GROUPS]) {
    const container = group === 'basic' ? list.querySelector('#status-basic') : extras;
    const heading = element('div',null,'status-heading');
    heading.append(element('strong',group));
    container.append(heading);
    if (group === 'idle') container.append(form.querySelector('#idle-settings'));
    for (const name of names) {
      const row = element('div',null,'status-option');
      const label = element('label',name);
      const button = element('button','preview');
      const input = element('input',null,'switch');
      input.name = input.id = statusKey(name);
      input.type = 'checkbox';
      input.setAttribute('role','switch');
      label.htmlFor = input.id;
      // 屏幕阅读器需要区分同一列表中的多个预览按钮。
      label.id = input.id + '-label';
      button.id = input.id + '-preview';
      button.setAttribute('aria-labelledby', button.id + ' ' + label.id);
      button.type = 'button';
      button.onclick = () => preview(name);
      const desc = element('p',name + '-help');
      desc.id = input.id + '-help';
      input.setAttribute('aria-describedby',desc.id);
      const copy = element('div',null,'setting-copy');
      copy.append(label,desc);
      row.append(copy,button,input);
      container.append(row);
    }
  }
  // 切换角色时只调整可用性，保留隐藏选项的草稿值。
  function sync(expanded = !list.hidden) {
    const settings = getSettings();
    const role = form.elements.characterId?.value || settings.characterId;
    const dragon = role === 'dragon' && !settings.characterAsset;
    // 其他角色保留原生开心和失败反馈，不展示龙娘的预览与标定。切回后沿用原选择。
    extras.hidden = extras.disabled = !dragon;
    circles.hidden = form.elements.statusCircles.disabled = !dragon;
    for (const button of list.querySelectorAll('#status-basic button')) button.hidden = !dragon;
    if (!dragon) preview.cancel();
    toggle.disabled = !supportsBasicSettings(role, settings.characterAsset);
    const help = form.querySelector('#status-help');
    help.hidden = toggle.disabled;
    help.dataset.i18n = dragon ? 'status.help' : 'status.basic-help';
    help.textContent = t(help.dataset.i18n);
    if (toggle.disabled) expanded = false;
    list.disabled = !master.checked;
    list.hidden = !expanded;
    form.querySelector('#idle-options').hidden = !form.elements.idleActionCycle.checked;
    toggle.setAttribute('aria-expanded',String(expanded));
  }
  toggle.onclick = () => sync(list.hidden);
  master.addEventListener('change', () => sync());
  form.elements.idleActionCycle.addEventListener('change', () => sync());
  return sync;
}
