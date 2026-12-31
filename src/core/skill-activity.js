// 把命令拆成顶层语句，保留带空格的路径。跳过引号内的命令示例与脚本块，不执行任何文本。
function statements(text){
  if(typeof text!=='string'||text.length>16384||/[@]['"]|<<|\x60/.test(text))return [];
  const list=[];let part='',quote='',nest=0;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quote){
      part+=ch;
      if(ch===quote){
        if(text[i+1]===quote)part+=text[++i];else quote='';
      }
    }else if(ch==='"'||ch==="'"){quote=ch;part+=ch}
    else if(ch==='#'&&!part.trim()) {while(i<text.length&&text[i]!=='\n')i++;part=''}
    else if('({'.includes(ch)){nest++;part+=ch}
    else if(')}'.includes(ch)){nest=Math.max(0,nest-1);part+=ch}
    else if(!nest&&';|&\r\n'.includes(ch)){if(part.trim())list.push(part.trim());part=''}
    else part+=ch;
  }
  if(quote||nest)return [];
  if(part.trim())list.push(part.trim());
  return list;
}
// 仅把显式读取技能入口的字面路径认作信号。“已装技能”、目录枚举、普通文档与动态路径均跳过。
export function readsSkill(command){
  let text=command;
  if(Array.isArray(command)){
    if(!command.every(a=>typeof a==='string'))return false;
    const exe=(command[0]||'').split(/[\\/]/).at(-1);
    if(/^(?:cat|head|less|more|type)(?:\.exe)?$/i.test(exe)){
      text=[exe,...command.slice(1).map(a=>a.includes(' ')?JSON.stringify(a):a)].join(' ');
    }else if(/^(?:powershell|pwsh|bash|sh|zsh|cmd)(?:\.exe)?$/i.test(exe))text=command.at(-1);
    else return false;
  }
  return statements(text).some(part=>{
    if(!/^(?:Get-Content|cat|type|head|less|more)\s/i.test(part)||/[$<>]/.test(part))return false;
    const args=part.match(/"[^"]*"|'[^']*'|[^\s]+/g).slice(1);
    let found=false;
    for(let i=0;i<args.length;i++){
      const a=args[i];
      if(/^-(?:LiteralPath|Path|Raw|Force|ReadOnly)$/i.test(a))continue;
      if(/^-(?:Encoding|ReadCount|TotalCount|n)$/i.test(a)){i++;continue}
      const file=a.replace(/^['"]|['"]$/g,'').replaceAll('\\','/').replace(/\/{2,}/g,'/');
      if(file.includes('/../')||!/(?:^|\/)skills\/(?:[^/]+\/)+SKILL\.md$/i.test(file))return false;
      found=true;
    }
    return found;
  });
}

// 只有成功的读取回执才代表技能入口已加载。只识别连接器和插件标识，内部工具保持原分类。
export function skillSignal(item) {
  if (item.type === 'CommandExecution')
    return item.exit_code === 0 && (!item.status || item.status === 'completed') && readsSkill(item.command);
  if (item.type !== 'McpToolCall' || ['codex_app','node_repl','cua_repl'].includes(item.server)) return false;
  // 仅接受非空的连接器或插件标识。
  const present = id => typeof id === 'string' && !!id.trim();
  return present(item.pluginId) || (item.server === 'codex_apps' &&
    (present(item.connectorId) || /^(github|gmail)[._]/.test(item.tool ?? '')));
}
