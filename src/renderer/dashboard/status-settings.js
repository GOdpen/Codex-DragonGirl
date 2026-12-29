import { STATUS_GROUPS, statusKey } from '../../shared/status-expressions.js';
import { paintStatus } from '../status-art.js';
import { DURATIONS } from '../../shared/status-cycle.js';
import { t } from '../../shared/i18n.js';

const element = (type, key, className) => {
  const node = document.createElement(type);
  if (className) node.className = className;
  if (key) node.dataset.i18n = 'status.' + key;
  return node;
};

// 预览只读仓库内的龙娘白衣素材，未保存的设置不发送到桌宠窗口。
export async function previewArt() {
  const [portrait, closed, hands, eyeAtlas] = await Promise.all(['.png','-prayer-eyes.webp','-prayer-hands.png','-expressions.png'].map(async suffix => {
    const img = new Image();
    img.src = new URL('../../../assets/characters/codex-dragon-girl' + suffix, import.meta.url);
    await img.decode();
    return img;
  }));
  return { portrait, closed, hands, eyeAtlas, atlas: true };
}

export function previewFrame(name, time) {
  const start = 0;
  if (name === 'combo') return { darkness: .94, sweat: 0, fire: time >= 650 ? 650 : null };
  if (name === 'circles') return { darkness: time < 1000 ? 0 : time < 2000 ? .6 : .9 };
  if (name === 'sweat' || name === 'fire') return { [name]: start };
  if (name === 'think' && time >= 3000) return { pose: { name:'idea', start:3000 } };
  return { pose: { name, start, closed: name === 'think' } };
}

function makePreview() {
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
  dialog.append(title, canvas, replay, close);
  document.body.append(dialog);
  let timer, promise, selected;
  close.onclick = () => dialog.close();
  dialog.onclose = () => cancelAnimationFrame(timer);
  replay.onclick = () => show(selected);
  async function show(name) {
    selected = name;
    title.textContent = t('status.' + name);
    cancelAnimationFrame(timer);
    const art = await (promise ??= previewArt());
    if (!dialog.open) dialog.showModal();
    const duration = name === 'think' ? 5000 : DURATIONS[name] ?? 3000;
    const started = performance.now();
    function draw() {
      const time = Math.min(performance.now() - started, duration - 1);
      paintStatus(layer, previewFrame(name,time), time, art);
      c.clearRect(0,0,canvas.width,canvas.height);
      c.drawImage(art.portrait,0,0,canvas.width,canvas.height);
      c.drawImage(layer,0,0);
      if (time < duration - 1 && dialog.open) timer = requestAnimationFrame(draw);
    }
    draw();
  }
  return show;
}

// 沿用外观页的草稿、国际化、保存及重置机制。总开关停用时保留各分项选择。
export function bindStatusSettings(form) {
  const preview = makePreview();
  const list = form.querySelector('#status-options');
  const toggle = form.querySelector('#status-toggle');
  const master = form.elements.statusExpressions;
  for (const [group, ...names] of STATUS_GROUPS) {
    const heading = element('div',null,'status-heading');
    heading.append(element('strong',group));
    if (group === 'load') {
      const combo = element('button','combo');
      combo.type = 'button';
      combo.onclick = () => preview('combo');
      heading.append(combo);
    }
    list.append(heading);
    for (const name of names) {
      const row = element('div',null,'status-option');
      const label = element('label',name);
      const button = element('button','preview');
      const input = element('input',null,'switch');
      input.name = input.id = statusKey(name);
      input.type = 'checkbox';
      input.setAttribute('role','switch');
      label.htmlFor = input.id;
      button.type = 'button';
      button.onclick = () => preview(name);
      const desc = element('p',name + '-help');
      desc.id = input.id + '-help';
      input.setAttribute('aria-describedby',desc.id);
      const copy = element('div',null,'setting-copy');
      copy.append(label,desc);
      row.append(copy,button,input);
      list.append(row);
    }
  }
  function sync(expanded = master.checked) {
    master.disabled = !form.elements.expressionsEnabled.checked;
    list.disabled = !master.checked || master.disabled;
    list.hidden = !expanded;
    toggle.setAttribute('aria-expanded',String(expanded));
  }
  toggle.onclick = () => sync(list.hidden);
  master.onchange = () => sync();
  form.elements.expressionsEnabled.addEventListener('change', () => sync(!list.hidden));
  return sync;
}
