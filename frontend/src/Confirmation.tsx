import { useEffect, useRef, useState } from 'react'
import { t, type Message } from './locale'

type Prompt = { message: Message; resolve: (ok:boolean)=>void }
let open: ((item:Prompt)=>void) | undefined
export function confirmAction(message: Message) {
  return new Promise<boolean>(resolve => open ? open({message,resolve}) : resolve(false))
}
export function Confirmation() {
  const [prompt,setPrompt] = useState<Prompt|null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { open=setPrompt; return () => { open=undefined } },[])
  useEffect(() => { if (prompt) dialog.current?.showModal() },[prompt])
  function finish(ok:boolean) { dialog.current?.close(); prompt?.resolve(ok); setPrompt(null) }
  return <dialog ref={dialog} aria-labelledby="confirm-title" onCancel={e=>{e.preventDefault();finish(false)}}>
    {prompt && <><h2 id="confirm-title">{t(prompt.message)}</h2><div className="controls">
      <button autoFocus onClick={()=>finish(false)}>{t('Cancel')}</button>
      <button onClick={()=>finish(true)}>{t('Confirm')}</button></div></>}
  </dialog>
}
