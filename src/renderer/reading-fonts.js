// 本地字体只包含书名和中文技能菜单用到的字形。使用同源资源，不加载远程字体。
let loading;
// 按需加载随包字体，后续预览共用同一加载任务。
export function prepareReadingFonts() {
  return loading ??= Promise.all([['Ma Shan Zheng','ma-shan-zheng'],['Caveat','caveat']].map(async ([name,file]) => {
    try {
      const source = await fetch(new URL('../../assets/characters/reading/'+file+'.ttf',import.meta.url));
      if (!source.ok) throw new Error(String(source.status));
      const face = new FontFace(name,await source.arrayBuffer());
      document.fonts.add(await face.load());
    } catch {
      // 文件缺失时让浏览器使用系统字体，不能阻止其他动作启动。
      console.warn('无法载入阅读字体',name);
    }
  }));
}
