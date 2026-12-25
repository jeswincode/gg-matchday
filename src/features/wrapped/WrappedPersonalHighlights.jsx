import { useId } from "react";
import BallersIcon from "../ballers/BallersIcon";
import "./wrapped-personal-highlights.css";

// Compact ticket-style personal reveal. All values come from the scoped
// season response; the client does not recompute rankings or achievements.
export function PersonalHighlight({ personal, NumberReveal, reduced }) {
  if (!personal) return null;
  return <aside className="bl-cinema-personal" aria-label="Your contribution">
    <div className="bl-cinema-personal-badge" aria-hidden="true"><BallersIcon name="profile"/><span>YOU</span></div>
    <div className="bl-cinema-personal-data">
      <span>{personal.label}</span>
      <strong><NumberReveal value={personal.value} reduced={reduced}/></strong>
      {personal.detail && <small>{personal.detail}</small>}
    </div>
    <div className="bl-cinema-personal-ticket" aria-hidden="true"><i/><i/><i/><i/><i/></div>
  </aside>;
}

export function PairedMonths({ items, NumberReveal, reduced }) {
  const max = Math.max(1, ...items.map(item => Number(item.value)));
  const columns = Math.min(6, items.length);
  return <div className="bl-cinema-paired" data-many={items.length > 6 || undefined}>
    <div className="bl-cinema-paired-legend"><span><i/>Community</span><span><i/>You</span></div>
    <div className="bl-cinema-paired-chart" style={{ "--month-columns": columns }}>
      {items.map((item, i) => <div className="bl-cinema-paired-month" key={i} aria-label={item.detail + ": " + item.value + " community matches, " + item.personal + " your appearances"}>
        <div className="bl-cinema-pair-bars" aria-hidden="true">
          {[[item.value, false], [item.personal, true]].map(([value, mine]) => <div className="bl-cinema-pair-track" key={String(mine)} data-mine={mine || undefined}>
            <div className="bl-cinema-pair-fill" style={{ "--bar-height": (Number(value)/max*100)+"%", "--bar-delay": (i*65+(mine?170:75))+"ms" }}>
              <strong><NumberReveal value={value} reduced={reduced}/></strong>
            </div>
          </div>)}
        </div>
        <span aria-hidden="true">{item.label}</span>
      </div>)}
    </div>
  </div>;
}

export function EvidenceGroups({ groups, reduced }) {
  const uid = useId();
  function jump(event, index) {
    const root = event.currentTarget.closest(".bl-cinema-evidence");
    const viewport = root?.closest(".bl-inline-evidence-scroll") || root?.closest(".bl-cinema-viewport");
    const target = root?.querySelectorAll(".bl-cinema-evidence-group")[index];
    if (!viewport || !target) return;
    const offset = target.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop;
    viewport.scrollTo({ top: offset - 8, behavior: reduced ? "instant" : "smooth" });
    target.focus({ preventScroll: true });
  }
  return <div className="bl-cinema-evidence">
    <p className="bl-cinema-evidence-hint"><BallersIcon name="down"/> Scroll to explore <i/> Tap right to continue</p>
    {groups.length > 1 && <div className="bl-cinema-evidence-jumps" aria-label="Jump to a list">
      {groups.map((g,i)=><button key={i} type="button" onClick={e=>jump(e,i)} aria-controls={uid+"-"+i} aria-label={g.label}>{g.label.replace(/ · .*$/,"").replace("Longest scoring streak","Scoring streak").replace("Longest winning streak","Winning streak")}</button>)}
    </div>}
    {groups.map((g,i)=><section id={uid+"-"+i} tabIndex={-1} aria-labelledby={uid+"-heading-"+i} className="bl-cinema-evidence-group" key={i}>
      <div className="bl-cinema-evidence-head"><h3 id={uid+"-heading-"+i}>{g.label}</h3><span>{g.rows.length}</span></div>
      <ol className="bl-cinema-evidence-rows">
        {g.rows.map((row,j)=><li data-mine={row.mine || undefined} className="bl-cinema-evidence-row" key={j} style={{"--row-index":Math.min(j,7)}}>
          {row.rank !== undefined && <span className="bl-cinema-evidence-rank">{row.rank}</span>}
          <div className="bl-cinema-evidence-name"><span>{row.label}{row.mine && <b>YOU</b>}</span>{row.detail && <small>{row.detail}</small>}</div>
          <strong>{row.value}</strong>
        </li>)}
      </ol>
    </section>)}
    <p className="bl-cinema-evidence-footer">End of list <i/> Tap right to continue</p>
  </div>;
}
