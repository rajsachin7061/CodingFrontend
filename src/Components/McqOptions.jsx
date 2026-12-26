export default function McqOptions({ item, onSelect, selected, disabled, verdict = "" }) {
  return <>
    <h2 style={{whiteSpace:"pre-wrap"}}>{item.question}</h2>
    <div className="answer-grid">
      {item.options.map((option, index) =>
        <button className={"answer-option " + (selected === option ? verdict : "")}
          aria-pressed={selected === option} disabled={disabled} key={index}
          onClick={() => onSelect(option, index)} type="button">{option}</button>)}
    </div>
  </>;
}
