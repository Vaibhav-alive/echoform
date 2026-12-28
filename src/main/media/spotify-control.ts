import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { app } from 'electron'

const COMMAND = /^(toggle|next|prev|shuffle|repeat|state|seek \d{1,8})$/
let child: ChildProcessWithoutNullStreams | null = null
let waiting: ((value: unknown) => void)[] = []

function start(): ChildProcessWithoutNullStreams {
  const folder = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  const script = join(folder, 'spotify-control.ps1')
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], {
    windowsHide: true
  })
  createInterface({ input: p.stdout }).on('line', (line) => {
    let value: unknown = null
    try {
      value = JSON.parse(line)
    } catch {
      // Not a reply: treat as no answer.
    }
    waiting.shift()?.(value)
  })
  const stop = (): void => {
    child = null
    waiting.splice(0).forEach((done) => done(null))
  }
  p.on('exit', stop)
  p.on('error', stop)
  return p
}

export function spotifyCommand(command: unknown): Promise<unknown> {
  if (typeof command !== 'string' || !COMMAND.test(command)) return Promise.resolve(null)
  child ??= start()
  return new Promise((resolve) => {
    waiting.push(resolve)
    child!.stdin.write(command + '\n')
  })
}
