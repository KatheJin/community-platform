export type Inline = {text:string;code?:boolean;href?:string}
export type Block = {kind:'p'|'quote'|'list'|'code';lines:string[]}

export function linkTarget(value:string):string|undefined {
  if (!/^https?:\/\//i.test(value) || /[\s\\\u0000-\u001f]/.test(value)) return
  try {
    const url = new URL(value)
    if (!url.username && !url.password && url.hostname) return url.href
  } catch { /* Keep malformed targets as plain text. */ }
}

export function inline(line:string):Inline[] {
  const result:Inline[]=[]
  const pattern=/`([^`\n]+)`|(!?)\[([^\[\]\n]{1,240})\]\(([^\s()]{1,2048})\)/g
  let end=0
  for(const match of line.matchAll(pattern)){
    result.push({text:line.slice(end,match.index)})
    if(match[1]) result.push({text:match[1],code:true})
    else {
      const href=match[2]?undefined:linkTarget(match[4])
      result.push(href?{text:match[3],href}:{text:match[3]})
    }
    end=match.index+match[0].length
  }
  return [...result,{text:line.slice(end)}]
}

export function blocks(source:string):Block[] {
  const result:Block[]=[]
  let current:Block|undefined, fenced=false
  for(const line of source.replaceAll('\r','').split('\n')){
    if(/^\s*```/.test(line)){
      fenced=!fenced
      current=fenced?{kind:'code',lines:[]}:undefined
      if(current) result.push(current)
    } else if(fenced){ current!.lines.push(line) }
    else if(!line.trim()){ current=undefined }
    else {
      const kind=/^> ?/.test(line)?'quote':/^[-*] /.test(line)?'list':'p'
      if(current?.kind!==kind){ current={kind,lines:[]};result.push(current) }
      current.lines.push(kind==='quote'?line.replace(/^> ?/,''):kind==='list'?line.slice(2):line)
    }
  }
  return result
}
