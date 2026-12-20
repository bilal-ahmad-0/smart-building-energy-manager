import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import { loader } from '@monaco-editor/react'

// Bundle Monaco locally (no CDN) so the editor works offline during a demo.
;(self as unknown as { MonacoEnvironment: unknown }).MonacoEnvironment = { getWorker: () => new EditorWorker() }
loader.config({ monaco })

export const LANG = 'sbdsl'
let registered = false
export function registerDsl() {
  if (registered) return
  registered = true
  monaco.languages.register({ id: LANG })
  monaco.languages.setMonarchTokensProvider(LANG, {
    keywords: ['RULE', 'WHEN', 'THEN', 'AND', 'OR', 'NOT', 'ON', 'OFF'],
    sensors: ['occupancy', 'temperature', 'target', 'load', 'power'],
    devices: ['lights', 'fan', 'ac'],
    tokenizer: {
      root: [
        [/\/\/.*$/, 'comment'],
        [/\/\*/, 'comment', '@comment'],
        [/-?\d+(\.\d+)?/, 'number'],
        [/==|!=|<=|>=|<|>/, 'operator'],
        [/true|false/, 'constant'],
        [/[A-Za-z_]\w*/, { cases: { '@keywords': 'keyword', '@sensors': 'variable.predefined', '@devices': 'type', '@default': 'identifier' } }],
        [/[{};,()]/, 'delimiter'],
      ],
      comment: [[/[^/*]+/, 'comment'], [/\*\//, 'comment', '@pop'], [/[/*]/, 'comment']],
    },
  } as monaco.languages.IMonarchLanguage)
  monaco.editor.defineTheme('sb-dark', {
    base: 'vs-dark', inherit: true,
    rules: [
      { token: 'keyword', foreground: '38bdf8', fontStyle: 'bold' },
      { token: 'variable.predefined', foreground: 'a78bfa' },
      { token: 'type', foreground: 'fbbf24' },
      { token: 'number', foreground: '34d399' },
      { token: 'constant', foreground: '34d399' },
      { token: 'operator', foreground: 'f472b6' },
      { token: 'comment', foreground: '5b6b88', fontStyle: 'italic' },
      { token: 'identifier', foreground: 'e2e8f0' },
    ],
    colors: { 'editor.background': '#0a101c', 'editor.lineHighlightBackground': '#111a2b', 'editorLineNumber.foreground': '#3a4a66' },
  })
}
export { monaco }
