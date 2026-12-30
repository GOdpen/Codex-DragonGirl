import { $, node } from './elements.js';
import { t } from '../../shared/i18n.js';
import { instanceLabel } from '../../shared/presentation.js';
import { validResumeMessage } from '../../shared/auto-resume.js';
import { syncSelects } from '../select.js';

// 选择器只改设置草稿，保存前不启动监测。对话标题只在当前管理窗口中缓存。
export function bindAutoResume({ getState, getDraft, visible, call, updateSelect, markDirty }) {
  const enabled = $('#resume-enabled'), options = $('#resume-options'), home = $('#resume-home');
  const thread = $('#resume-thread'), refresh = $('#resume-refresh'), add = $('#resume-add');
  const message = $('#resume-message'), hint = $('#resume-list-hint'), targets = $('#resume-targets');
  const titles = new Map();
  let items = [], request = 0, loadedHome = '', signature = '';

  // 用户重名或对话未命名时，仍可按短编号区分。
  function label(item) {
    return (titles.get(item.scope) || t('resume.untitled')) + ' · ' + item.threadId.slice(-8);
  }

  // 当前列表过滤已选对话，在不同实例间切换也保留之前添加的范围。
  function renderChoices() {
    const selected = new Set(getDraft().autoResumeTargets.map(row => row.scope));
    const rows = items.filter(item => !selected.has(item.scope));
    thread.disabled = !rows.length;
    updateSelect('#resume-thread', rows.map(item => [item.scope, label(item)]), t('select.select-an-option'));
    add.disabled = !thread.value;
  }

  // 监控快照更新频繁，只有状态或列表有变化时才重建，避免抢走键盘焦点。
  function renderTargets() {
    if (!visible() || !enabled.checked || !getDraft()) return;
    const state = getState();
    const rows = getDraft().autoResumeTargets.map(item => {
      const instance = state.instances.find(i => i.id === item.homeId);
      const status = state.resumeStatus?.[item.scope];
      const text = !instance ? t('resume.unavailable') : !status ? t('resume.draft')
        : t('resume.' + status.status, { count: status.count });
      return [item.scope, label(item), (instance ? instanceLabel(instance, state.settings) + ' · ' : '') + text];
    });
    const key = JSON.stringify([rows, t('dashboard.remove')]);
    if (signature === key) return;
    signature = key;
    targets.replaceChildren();
    for (const [scope, name, text] of rows) {
      const row = node('div', 'setting-row'), copy = node('div', 'setting-copy'), control = node('div', 'setting-control');
      const remove = node('button', '', t('dashboard.remove'));
      remove.type = 'button';
      remove.setAttribute('aria-label', t('dashboard.remove') + ' ' + name);
      // 只取消这个目标，不修改同一实例内其余对话的设置。
      remove.addEventListener('click', () => {
        const draft = getDraft();
        draft.autoResumeTargets = draft.autoResumeTargets.filter(item => item.scope !== scope);
        markDirty();
        renderTargets();
        renderChoices();
      });
      copy.append(node('span', 'setting-label', name), node('p', '', text));
      control.append(remove);
      row.append(copy, control);
      targets.append(row);
    }
  }

  // 切换实例或撤销草稿后丢弃迟到的列表，不自动选中任何对话。
  async function load() {
    const token = ++request, id = home.value;
    items = [];
    loadedHome = id;
    refresh.disabled = true;
    renderChoices();
    hint.textContent = id ? t('account-tests.loading') : t('resume.pick-home');
    if (!id) return;
    try {
      const list = await call('resume-choices', id);
      if (token !== request || home.value !== id || !enabled.checked) return;
      items = list;
      for (const item of list) titles.set(item.scope, item.title);
      hint.textContent = t(items.length ? 'resume.pick' : 'resume.none');
      renderChoices();
      renderTargets();
    } catch {
      if (token === request) hint.textContent = t('resume.unavailable');
    } finally {
      if (token === request) refresh.disabled = !home.value;
    }
  }

  // 未进入行为页前不读取对话。仅有一个实例时省去选目录步骤，用户仍需亲自添加目标。
  function sync(reset = false) {
    options.hidden = options.disabled = !enabled.checked;
    if (reset || options.hidden) {
      request++;
      loadedHome = '';
      message.setCustomValidity('');
    }
    if (!visible() || options.hidden || !getDraft()) return;
    const state = getState(), draft = getDraft();
    const instances = state.instances.filter(i => !draft.hiddenHomes.includes(i.home));
    updateSelect('#resume-home', instances.map(i => [i.id, instanceLabel(i, state.settings)]), t('select.select-an-option'));
    if (!home.value) home.value = instances.length === 1 ? instances[0].id : draft.autoResumeTargets[0]?.homeId || '';
    home.disabled = !instances.length;
    syncSelects(home.parentElement);
    renderTargets();
    if (!loadedHome || loadedHome !== home.value) void load();
    else renderChoices();
  }

  // 文案进入队列前必须可见、单行且非空。
  function validateMessage() {
    message.setCustomValidity(validResumeMessage(message.value) ? '' : t('resume.message-help'));
  }

  enabled.addEventListener('input', () => {
    sync(true);
    if (enabled.checked) validateMessage();
  });
  message.addEventListener('input', validateMessage);
  home.addEventListener('change', load);
  refresh.addEventListener('click', load);
  thread.addEventListener('change', () => { add.disabled = !thread.value; });
  // 永不将名称、消息正文或原始账号信息写入绑定记录。
  add.addEventListener('click', () => {
    const row = items.find(item => item.scope === thread.value && item.homeId === home.value);
    const draft = getDraft();
    if (!row || draft.autoResumeTargets.some(item => item.scope === row.scope)) return;
    draft.autoResumeTargets.push({ homeId: row.homeId, threadId: row.threadId, scope: row.scope });
    markDirty();
    renderChoices();
    renderTargets();
  });
  return { sync, renderTargets };
}
