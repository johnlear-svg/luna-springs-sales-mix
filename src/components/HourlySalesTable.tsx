import type { HourlySalesReport } from '../types'
import { areaSubtotal, formatHourlyCell, grandTotal, rowTotal } from '../lib/hourly'

type Props = { report: HourlySalesReport }

/** Hourly grid without Sales Area column — venue is Luna Springs. */
export function HourlySalesTable({ report }: Props) {
  const grand = grandTotal(report)
  const grandSum = rowTotal(grand)

  // Flatten divisions across areas (area name dropped from UI)
  const flatDivisions = report.areas.flatMap((area) =>
    area.divisions.map((d) => ({
      key: `${area.areaName || 'venue'}-${d.divisionName}`,
      divisionName: d.divisionName,
      values: d.values,
    })),
  )

  return (
    <div className="hourly-wrap panel">
      <div className="hourly-meta">
        <div>
          <span className="hourly-measure">Measure: {report.measure}</span>
          {report.isTemplate && <span className="hourly-badge">Sample template</span>}
        </div>
        {report.note ? <p className="hourly-note">{report.note}</p> : null}
      </div>
      <div className="hourly-scroll">
        <table className="hourly-table hourly-table-no-area">
          <thead>
            <tr>
              <th className="col-div">Division</th>
              {report.hours.map((h) => (
                <th key={h} className="col-hour">
                  {h}
                </th>
              ))}
              <th className="col-total">Total</th>
            </tr>
          </thead>
          <tbody>
            {flatDivisions.map((div) => (
              <tr key={div.key} className="row-div">
                <td className="cell-div-only">{div.divisionName}</td>
                {div.values.map((v, i) => (
                  <td key={report.hours[i]} className="num">
                    {formatHourlyCell(v)}
                  </td>
                ))}
                <td className="num">{formatHourlyCell(rowTotal(div.values))}</td>
              </tr>
            ))}
            {report.areas.map((area) => {
              const sub = areaSubtotal(area, report.hours.length)
              if (report.areas.length <= 1) return null
              return (
                <tr key={`sub-${area.areaName}`} className="row-subtotal">
                  <td className="cell-label">Subtotal</td>
                  {sub.map((v, i) => (
                    <td key={report.hours[i]} className="num">
                      {formatHourlyCell(v)}
                    </td>
                  ))}
                  <td className="num">{formatHourlyCell(rowTotal(sub))}</td>
                </tr>
              )
            })}
            <tr className="row-total">
              <td className="cell-label">Total</td>
              {grand.map((v, i) => (
                <td key={report.hours[i]} className="num total-cell">
                  {formatHourlyCell(v)}
                </td>
              ))}
              <td className="num total-cell">{formatHourlyCell(grandSum)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
