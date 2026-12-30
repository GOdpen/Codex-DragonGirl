import { $ } from './elements.js';
import { t } from '../../shared/i18n.js';
import { validResumeMessage } from '../../shared/auto-resume.js';

// 复用系统设置的草稿与保存流程。打开开关不要求填写其他字段，也不会触发会话查询。
export function bindAutoResume(getState) {
  const enabled = $('#resume-enabled'), options = $('#resume-options'), advanced = $('#resume-advanced');
  const message = $('#resume-message'), status = $('#resume-status');

  // 仅展示后台的实际状态，未保存时不把草稿显示成已经生效。
  function renderStatus() {
    const state = getState();
    const current = state.resumeStatus;
    status.hidden = !enabled.checked || !state.settings.autoResumeEnabled || !current;
    if (status.hidden) return;
    const text = t('resume.' + current.status, { count: current.count });
    if (status.textContent !== text) status.textContent = text;
  }

  // 折叠时仍可看到实际文案、等待时间与次数，不需要先展开才能核对。
  function sync(reset = false) {
    options.hidden = options.disabled = !enabled.checked;
    if (reset || options.hidden) advanced.open = false;
    message.setCustomValidity(options.hidden || validResumeMessage(message.value) ? '' : t('resume.message-help'));
    $('#resume-summary').textContent = t('resume.summary', {
      message: message.value, delay: $('#resume-delay').value, limit: $('#resume-limit').value,
    });
    renderStatus();
  }

  enabled.addEventListener('input', () => sync());
  options.addEventListener('input', () => sync());
  // 从其他页签保存时，自动展开需要修正的高级字段。
  options.addEventListener('invalid', () => { advanced.open = true; }, true);
  return { sync, renderStatus };
}
