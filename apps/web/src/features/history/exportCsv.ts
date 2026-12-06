import { t, type MessageKey } from '../../i18n'
import { downloadCsv, type CsvCell } from '../../lib/csv'
import { dayIn } from '../../lib/history-period'
import { fieldName, tableName } from '../../lib/proposals'
import { store } from '../../lib/store'
import type { ChangeSet } from './types'
import { actorOf, areaOf, fields, timeOf } from './useHistoryText'
import type { HistoryText } from './useHistoryText'

/** CSV: what is shown (loaded and filtered), one line per changed field. */
export function exportHistoryCsv(shown: ChangeSet[], text: HistoryText, today: string) {
  const { summary, valueOf } = text
  const H = (k: string) => t(`history.csvCol.${k}` as MessageKey)
  const out: CsvCell[][] = [
    [
      H('date'),
      H('time'),
      H('who'),
      H('area'),
      H('what'),
      H('table'),
      H('op'),
      H('field'),
      H('before'),
      H('after'),
      H('reverted'),
    ],
  ]
  for (const s of shown) {
    const d = dayIn(new Date(s.at), store.preferences.timezone)
    for (const c of s.changes) {
      const fs = fields(c)
      for (const f of fs.length ? fs : [{ k: '', b: undefined, a: undefined }]) {
        out.push([
          d,
          timeOf(s.at),
          actorOf(s),
          areaOf(s),
          summary(s),
          tableName(c.tableName),
          t(`history.op.${c.op}`),
          f.k ? fieldName(f.k, c.tableName) : '',
          f.k && c.op !== 'insert' ? valueOf(f.k, f.b, c.tableName) : '',
          f.k && c.op !== 'delete' ? valueOf(f.k, f.a, c.tableName) : '',
          s.revertedBy ? t('history.yes') : '',
        ])
      }
    }
  }
  downloadCsv(`${t('history.csvName')}-${today}.csv`, out)
}
