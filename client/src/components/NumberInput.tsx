export function NumberInput({
    value,
    max,
    className,
    onChange,
}: {
    value: number;
    max: number;
    className: string;
    onChange: (value: number) => void;
}) {
    return (
        <input
            type="number"
            required
            className={className}
            //An empty box reads as NaN, where Number('') would turn it into 0
            value={Number.isNaN(value) ? '' : value}
            min={0}
            max={max}
            onChange={(e) => onChange(e.target.valueAsNumber)}
        />
    );
}
