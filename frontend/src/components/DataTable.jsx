export default function DataTable({ columns, rows, empty }) {
  return rows.length ? <div className="table-wrap"><table><thead><tr>{columns.map(col => <th scope="col" key={col.key}>{col.label}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={row.id || row.email || i}>{columns.map(col => <td key={col.key}>{col.render ? col.render(row) : row[col.key]}</td>)}</tr>)}</tbody></table></div> : <div className="empty-state"><strong>No results found</strong><span>{empty || 'Try adjusting your filters or search.'}</span></div>;
}
