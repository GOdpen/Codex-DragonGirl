import * as T from '../vendor/three.module.min.js';
import { modelFor } from './roster.js';
import { packModel } from './model-data.js';

// 工作线程只处理本插件名册的离线模型，不接触 DOM、宿主桥接、用户数据和系统设备。
self.onmessage = async ({ data: { id, detail, picking } }) => {
  let actor;
  try {
    const lib = await modelFor(id);
    actor = lib.createActor(T, { detail, height: 1.25 });
    const { packed, buffers } = packModel(actor.model, picking);
    self.postMessage(packed, buffers);
  } catch {
    self.postMessage(null);
  } finally {
    actor?.dispose();
  }
};
