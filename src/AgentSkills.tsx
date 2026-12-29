import { invoke } from '@tauri-apps/api/core'
import { Check, Copy, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { tr } from './i18n.ts'
import { Button } from './Media.tsx'
import './agentSkills.css'

type Target = {
  key: 'shared' | 'claude' | 'antigravity'
  path: string
  detected: boolean
  status: 'installed' | 'conflict' | 'missing' | 'failed' | 'update'
}
type Setup = { cli: string; skill: string; targets: Target[] }

function Location({ name, path }: { name: string; path: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <div className="cliLocation">
      <span>{name}</span>
      <input aria-label={name} readOnly value={path} title={path} onFocus={(e) => e.currentTarget.select()} />
      <Button
        title={tr('Copy file path') + ' · ' + name}
        onClick={() => {
          void navigator.clipboard.writeText(path).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }}
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  )
}
export function AgentSkills() {
  const [data, setData] = useState<Setup>()
  const [chosen, choose] = useState<string[]>([])
  const [pending, busy] = useState(false)
  const [failure, failed] = useState(false)
  const [done, finish] = useState(false)
  function scan(install: string[]) {
    failed(false)
    busy(true)
    finish(false)
    void invoke<Setup>('cli_skills', { install })
      .then((info) => {
        setData(info)
        const available = info.targets.filter((t) => t.status === 'missing' || t.status === 'update')
        const detected = available.filter((t) => t.detected || t.status === 'update')
        choose((detected.length ? detected : available.filter((t) => t.key === 'shared')).map((t) => t.key))
        finish(
          install.length > 0 && info.targets.some((t) => install.includes(t.key) && t.status === 'installed'),
        )
      })
      .catch(() => failed(true))
      .finally(() => busy(false))
  }
  useEffect(() => scan([]), [])
  const labels = {
    shared: 'Codex · Cursor · GitHub Copilot · Gemini CLI · OpenCode',
    claude: 'Claude Code',
    antigravity: 'Antigravity',
  }
  const status = {
    installed: tr('Installed'),
    update: tr('Update available'),
    conflict: tr('Existing Skill kept'),
    failed: tr('Could not install Skill'),
    missing: '',
  }
  return (
    <>
      <h4 className="cliSkillTitle">
        {tr('Agent skills')}
        <button
          className="primary"
          type="button"
          disabled={pending || !chosen.length}
          onClick={() => scan(chosen)}
        >
          <Plus />
          {tr('Add Skill')}
        </button>
      </h4>
      <p>{tr('Select where to install the GoRef Skill. Tools sharing a folder can all use it.')}</p>
      {data?.targets.map((t) => {
        const installed = t.status === 'installed'
        return (
          <label className="cliTarget" key={t.key} title={t.path}>
            <input
              type="checkbox"
              checked={installed || chosen.includes(t.key)}
              disabled={pending || installed || t.status === 'conflict'}
              onChange={(e) => {
                choose(e.target.checked ? [...chosen, t.key] : chosen.filter((k) => k !== t.key))
              }}
            />
            <span>{labels[t.key]}</span>
            <small>{status[t.status] || (t.detected ? tr('Detected') : '')}</small>
          </label>
        )
      })}
      {failure && <p role="alert">{tr('Could not access CLI settings')}</p>}
      {done && <p role="status">{tr('Skill installed. Restart your agent if it does not appear.')}</p>}
      {data && (
        <>
          <h4>{tr('File locations')}</h4>
          <Location name="CLI" path={data.cli} />
          <Location name="Skill" path={data.skill} />
        </>
      )}
    </>
  )
}
