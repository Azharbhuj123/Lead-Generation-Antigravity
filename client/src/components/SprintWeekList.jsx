import { progressColor } from '../utils/helpers';

export default function SprintWeekList({ items }) {
  return items.map((p) => (
    <div key={p.week} className="sprint-week">
      <div className="sprint-num mono text-muted">{p.week}</div>
      <div className="sprint-body">
        <div className="sprint-title">{p.title}</div>
        <div className="sprint-focus">{p.focus}</div>
        <div className="sprint-prog">
          <div className="prog-wrap">
            <div
              className="prog-fill"
              style={{
                width: `${p.prog}%`,
                background: progressColor(p.prog),
              }}
            />
          </div>
        </div>
      </div>
    </div>
  ));
}
