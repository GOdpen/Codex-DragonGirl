import * as T from '../vendor/three.module.min.js';
import { modelFor } from './roster.js';
import { unpackModel } from './model-data.js';

// 小屋生活与预览台共用短时队列。限制并行数量，长时间不用就收回工作线程和建模临时堆。
const idle = [],
  active = new Set(),
  queue = [];
let disabled = typeof Worker === 'undefined',
  closed = false,
  timer = 0;

// 已构建的模型不进入全局缓存。每位角色单独释放动画和 GPU 资源。
function retire() {
  for (const worker of idle) worker.terminate();
  idle.length = 0;
}
// 只从签名包内启动同源模块。图形环境不支持工作线程时仍能按原流程加载角色。
function workerForJob() {
  if (idle.length) return idle.pop();
  if (disabled) return null;
  try {
    return new Worker(new URL('./model-worker.js', import.meta.url), { type: 'module' });
  } catch {
    disabled = true;
    return null;
  }
}
// 一次只向一个线程发送一项构建。轮换过快时先淘汰已经不需要的请求。
function pump() {
  clearTimeout(timer);
  const limit = globalThis.navigator?.hardwareConcurrency >= 6 ? 2 : 1;
  while (queue.length && active.size < limit) {
    const job = queue.shift();
    if (closed || !job.needed()) {
      job.resolve(null);
      continue;
    }
    const worker = workerForJob();
    if (!worker) {
      job.resolve(null);
      continue;
    }
    active.add(job);
    // 首次创建失败或超时只影响当前工作线程，晚到的消息不能激活旧角色。
    function finish(packet) {
      if (!active.delete(job)) return;
      clearTimeout(job.timeout);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (!packet || closed) {
        worker.terminate();
        if (!closed) disabled = true;
      } else idle.push(worker);
      job.resolve(packet);
      if (!closed) pump();
    }
    job.finish = finish;
    job.timeout = setTimeout(() => finish(null), 12000);
    // 原始顶点缓冲转交给当前请求。
    worker.onmessage = ({ data }) => finish(data);
    // 模块不可用时回退到同一份已签名的模型实现。
    worker.onerror = worker.onmessageerror = (event) => {
      event.preventDefault();
      finish(null);
    };
    worker.postMessage({ id: job.id, detail: job.detail, picking: job.picking });
  }
  if (!active.size && !queue.length) timer = setTimeout(retire, 9000);
}
// 两侧替补在可见角色之后预备。外部请求过期时不创建无主的 Three 对象。
export async function makeActor(id, detail, needed, { waiting = false, picking = false } = {}) {
  if (closed || !needed()) return null;
  const geometry = new Promise((resolve) => {
    const job = { id, detail, needed, resolve, picking, waiting };
    if (waiting) queue.push(job);
    else {
      const last = queue.findIndex((task) => task.waiting);
      queue.splice(last < 0 ? queue.length : last, 0, job);
    }
    pump();
  });
  const [lib, packet] = await Promise.all([modelFor(id), geometry]);
  if (closed || !needed()) return null;
  const model = packet ? unpackModel(packet) : null;
  return lib.createActor(T, { model, detail, height: 1.25 });
}
// 页面销毁时立即结清队列，不在另一个插件或后台窗口保留任务。
export function closeModels() {
  closed = true;
  clearTimeout(timer);
  for (const job of queue.splice(0)) job.resolve(null);
  for (const job of active) job.finish(null);
  retire();
}
