// 场景移除时只销毁该地点独占的图形资源，防止跨场景共用的环境贴图变黑。
function resources(place, assets) {
  for (const root of [place.world, place.life?.world]) {
    if (!root) continue;
    // 合并同一物件重复使用的材质、贴图与阴影目标。
    root.traverse((item) => {
      if (item.shadow?.map) assets.add(item.shadow.map);
      if (item.geometry) assets.add(item.geometry);
      if (item.isInstancedMesh) assets.add(item);
      if (!item.material) return;
      for (const m of Array.isArray(item.material) ? item.material : [item.material]) {
        assets.add(m);
        for (const x of Object.values(m)) if (x?.isTexture) assets.add(x);
      }
    });
  }
  return assets;
}

// 地图和主屋常驻。详细地点保留当前和最近回访的一处，其余只保存镜头与参观楼层。
export function sceneCache(places, keep = 2, shared = []) {
  const history = new Map();
  // 进入时把记录移到最近使用的一端，同一地点取消后立即重入不重复建模。
  function touch(id) {
    const place = places.get(id);
    places.delete(id);
    places.set(id, place);
    if (!place.visited && history.has(id)) {
      const last = history.get(id);
      place.section?.set(last.floor);
      place.lens.restore(last.camera);
      place.visited = true;
    }
  }
  // 只清理已离开的模型。仍在加载和已经取消的场景绝不能挤掉当前显示的画面。
  function trim(current, preparing) {
    const list = Array.from(places.keys()).filter((id) => id !== 'home' && id !== 'map');
    let left = list.length;
    for (const id of list) {
      if (left <= keep) break;
      if (id === current || id === preparing) continue;
      const place = places.get(id);
      if (place.visited) history.set(id, { camera: place.lens.snapshot(), floor: place.section?.get() });
      place.dispose?.();
      places.delete(id);
      const items = resources(place, new Set()),
        retained = new Set(shared);
      for (const stay of places.values()) resources(stay, retained);
      for (const item of items) if (!retained.has(item)) item.dispose();
      left--;
    }
  }
  return { touch, trim };
}
