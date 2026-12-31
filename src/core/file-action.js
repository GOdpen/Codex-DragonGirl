// 只看命令名、静态参数和重定向。未知语法退回敲命令，不缓存路径或文件内容。
const reads = new Set([
  'ls', 'll', 'la', 'dir', 'gci', 'get-childitem', 'get-content', 'gc', 'cat', 'type',
  'head', 'tail', 'less', 'more', 'bat', 'rg', 'grep', 'egrep', 'fgrep', 'find', 'fd',
  'tree', 'stat', 'wc', 'glob', 'list', 'read', 'view', 'read_file', 'read_text_file',
  'list_directory', 'list_dir', 'search_files', 'read_multiple_files', 'select-string',
]);
const writes = new Set([
  'apply_patch', 'write', 'write_file', 'edit', 'edit_file', 'multiedit', 'replace',
  'replace_file', 'create', 'create_file', 'new-item', 'set-content', 'add-content',
  'out-file', 'touch',
]);
const shell = /^(?:bash|zsh|sh|pwsh|powershell|cmd)$/i;
const flag = /^(?:-lc|-c|-command|\/c)$/i;
// 从不同系统的可执行文件路径中提取统一的小写命令名。
const executable = name => name.split(/[\\/]/).at(-1).toLowerCase().replace(/\.exe$/, '');

// argv 中的普通参数即使包含管道、重定向或命令名，也不代表另一次调用。
function action(tool, args) {
  if (writes.has(tool) || tool === 'sed' && args.some(a => /^(-i|--in-place)/.test(a))) return 'write';
  return reads.has(tool) ? 'read' : 'command';
}

// 只分类可静态判断的读写操作，不解析或运行动态脚本。
export function classify(sample) {
  if (Array.isArray(sample)) {
    if (!sample.length || sample.length > 1024 || !sample.every(v => typeof v === 'string')) return 'command';
    const tool = executable(sample[0]);
    const option = shell.test(tool) ? sample.findIndex(value => flag.test(value)) : -1;
    if (option < 0) return action(tool, sample.slice(1));
    sample = sample[option + 1];
  }
  if (typeof sample !== 'string' || sample.length > 16384) return 'command';
  let src = sample.trim().replace(/^(?:\$ |PS> )/i, '');
  const nested = src.match(/^(\S+)\s+(\S+)\s+(['"])([\s\S]+)\3$/);
  if (nested && shell.test(executable(nested[1])) && flag.test(nested[2])) src = nested[4];

  // 跳过引号中的示例、行尾注释和文件描述符合并。显式写文件优先于读取。
  const flat = src.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '_')
    .replace(/(^|\s)#[^\n]*/g, '$1').replace(/\d*>&\d+|\b2>>?\s*\S+/g, ' ');
  if (/['"\x60]|\$\(|<</.test(flat)) return 'command';
  if (flat.includes('>')) return 'write';
  let result = 'command';
  for (const part of flat.split(/&&|\|\|?|;|\n/)) {
    const [name, ...args] = part.trim().split(/\s+/);
    const kind = action(executable(name), args);
    if (kind === 'write') return kind;
    if (kind === 'read') result = kind;
  }
  return result;
}
