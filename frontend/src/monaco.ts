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
      { token: 'keyword', foreground: '2dd4bf', fontStyle: 'bold' },
      { token: 'variable.predefined', foreground: 'cbd5e1' },
      { token: 'type', foreground: 'fbbf24' },
      { token: 'number', foreground: 'f87171' },
      { token: 'constant', foreground: 'fbbf24' },
      { token: 'operator', foreground: '94a3b8' },
      { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
      { token: 'identifier', foreground: 'f1f5f9' },
    ],
    colors: {
      'editor.background': C.chromeBg,
      'editor.lineHighlightBackground': C.chromeSurface,
      'editor.lineHighlightBorder': '#00000000',
      'editorLineNumber.foreground': '#475569',
      'editorLineNumber.activeForeground': C.chromeMuted,
      'editor.selectionBackground': '#1b434b',
      'editor.inactiveSelectionBackground': '#182b38',
      'editorCursor.foreground': C.chromeAccent,
      'editorIndentGuide.background1': C.chromeLine,
    },
  })
}
export { monaco }
