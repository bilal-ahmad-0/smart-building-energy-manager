import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import { loader } from '@monaco-editor/react'
import { C } from './lib/theme'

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
      { token: 'keyword', foreground: '6fb3c2', fontStyle: 'bold' },
      { token: 'variable.predefined', foreground: 'c0c3b6' },
      { token: 'type', foreground: 'c9a46a' },
      { token: 'number', foreground: 'b08a7c' },
      { token: 'constant', foreground: 'c9a46a' },
      { token: 'operator', foreground: '8f9486' },
      { token: 'comment', foreground: '6b7064', fontStyle: 'italic' },
      { token: 'identifier', foreground: 'e5e6de' },
    ],
    colors: {
      'editor.background': C.bg,
      'editor.lineHighlightBackground': C.surface,
      'editor.lineHighlightBorder': '#00000000',
      'editorLineNumber.foreground': '#4c5146',
      'editorLineNumber.activeForeground': C.muted,
      'editor.selectionBackground': '#2c3f3d',
      'editor.inactiveSelectionBackground': '#26312f',
      'editorCursor.foreground': C.accent,
      'editorIndentGuide.background1': C.line,
    },
  })
}
export { monaco }
