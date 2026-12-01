"use client";

import { BookOpen, Check, ChevronDown, CircleAlert, Eye, EyeOff, Plus, RotateCcw, SlidersHorizontal, Trash2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { curveColors, templates, type EquationTemplate } from "@/lib/equations";
import { analyzeExpression, formatExpression, MAX_EXPRESSION_LENGTH } from "@/lib/expression";
import { rangeSchema, type SliderRange, type SliderSettings } from "@/lib/sliders";
import { useWorkspace, type Equation } from "@/lib/workspace";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Menu, MenuContent, MenuIndicator, MenuItem, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "./ui/menu";

const rangeFields = [{ key: "min", label: "Minimum" }, { key: "max", label: "Maximum" }, { key: "step", label: "Step" }] as const;

function RangeEditor({ name, equationLabel, slider, onSave }: {
  name: string;
  equationLabel: string;
  slider: SliderSettings;
  onSave: (range: SliderRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ min: "", max: "", step: "" });
  const [error, setError] = useState("");
  const errorId = useId();

  function handleOpen(next: boolean) {
    if (next) {
      setDraft({ min: String(slider.min), max: String(slider.max), step: String(slider.step) });
      setError("");
    }
    setOpen(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = rangeSchema.safeParse({
      min: draft.min.trim() ? Number(draft.min) : NaN,
      max: draft.max.trim() ? Number(draft.max) : NaN,
      step: draft.step.trim() ? Number(draft.step) : NaN,
    });
    if (!result.success) {
      setError("Enter a minimum below the maximum and a positive step that fits within the range.");
      return;
    }
    onSave(result.data);
    setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpen}>
      <Dialog.Trigger asChild>
        <Button variant="ghost" size="icon" className="parameter-settings" aria-label={`Configure ${name} range for ${equationLabel}`} title={`Configure ${name} range`}><SlidersHorizontal /></Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <div className="dialog-heading">
            <Dialog.Title>Slider range for <span className="font-mono">{name}</span></Dialog.Title>
            <Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close"><X /></Button></Dialog.Close>
          </div>
          <Dialog.Description className="dialog-description">Set the bounds and increment for this parameter.</Dialog.Description>
          <form noValidate onSubmit={submit}>
            <div className="range-fields">
              {rangeFields.map(({ key, label }) => (
                <label key={key}>
                  {label}
                  <Input type="number" step="any" inputMode="decimal" value={draft[key]} aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
                    onChange={(event) => {
                      setDraft({ ...draft, [key]: event.target.value });
                      setError("");
                    }} />
                </label>
              ))}
            </div>
            {error && <p id={errorId} role="alert" className="range-error">{error}</p>}
            <div className="dialog-actions">
              <Dialog.Close asChild><Button type="button">Cancel</Button></Dialog.Close>
              <Button type="submit" variant="primary">Apply range</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const Parameter = memo(function Parameter({ id, name, equationLabel, slider }: {
  id: string; name: string; equationLabel: string; slider: SliderSettings;
}) {
  const inputId = useId();
  const setValue = useWorkspace((state) => state.setValue);
  const setRange = useWorkspace((state) => state.setRange);
  const [draft, setDraft] = useState<string | null>(null);
  const percent = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;

  return (
    <div className="parameter">
      <label className="parameter-name" htmlFor={inputId}>{name}</label>
      <input className="slider" id={inputId} type="range" min={slider.min} max={slider.max} step={slider.step} value={slider.value}
        aria-label={`${name} parameter for ${equationLabel}`} style={{ "--progress": `${percent}%` } as CSSProperties}
        onChange={(event) => {
          setDraft(null);
          setValue(id, name, event.target.valueAsNumber);
        }} />
      <Input className="parameter-value" type="number" step="any" inputMode="decimal" aria-label={`${name} value for ${equationLabel}`}
        value={draft ?? slider.value} onChange={(event) => {
          setDraft(event.target.value);
          setValue(id, name, event.target.valueAsNumber);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === "Escape") setDraft(null);
        }} />
      <RangeEditor name={name} equationLabel={equationLabel} slider={slider} onSave={(range) => setRange(id, name, range)} />
    </div>
  );
});

const EquationCard = memo(function EquationCard({ equation, index, focusId }: {
  equation: Equation; index: number; focusId: string | null;
}) {
  const { id, source, visible, color, sliders } = equation;
  const equationLabel = `Equation ${index + 1}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const sourceId = useId();
  const feedbackId = useId();
  const setSource = useWorkspace((state) => state.setSource);
  const setColor = useWorkspace((state) => state.setColor);
  const setVisible = useWorkspace((state) => state.setVisible);
  const deleteEquation = useWorkspace((state) => state.deleteEquation);
  const resetParameters = useWorkspace((state) => state.resetParameters);
  const expression = useMemo(() => analyzeExpression(source), [source]);
  const preview = useMemo(() =>
    expression.kind === "ready" ? formatExpression(source, expression.tex) : undefined, [source, expression]);
  const parameters = expression.kind === "ready" ? expression.parameters : Object.keys(sliders);

  useEffect(() => {
    if (id !== focusId) return;
    inputRef.current?.focus();
    if (inputRef.current) inputRef.current.setSelectionRange(source.length, source.length);
  // Focus is tied to the newly appended equation.
  }, [id, focusId]);

  return (
    <article className="equation-card" aria-label={equationLabel} data-visible={visible} style={{ "--equation-color": `var(--curve-${color})` } as CSSProperties}>
      <div className="equation-toolbar">
        <Menu>
          <MenuTrigger asChild>
            <Button className="swatch-button" size="icon" variant="ghost" title="Change curve color" aria-label={`Color for ${equationLabel}, ${curveColors[color]}`}>
              <span className="curve-swatch" />
            </Button>
          </MenuTrigger>
          <MenuContent align="start" aria-label="Curve color" className="color-menu">
            <MenuRadioGroup value={String(color)} onValueChange={(value) => setColor(id, Number(value))}>
              {curveColors.map((option, optionIndex) => (
                <MenuRadioItem key={option} value={String(optionIndex)}>
                  <span className="curve-swatch" style={{ "--equation-color": `var(--curve-${optionIndex})` } as CSSProperties} />
                  {option}
                  <MenuIndicator className="menu-indicator"><Check size={15} /></MenuIndicator>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
        <label className="equation-name" htmlFor={sourceId}>{equationLabel}</label>
        <div className="equation-actions">
          <Button variant="ghost" size="icon" aria-label={`Show ${equationLabel}`} aria-pressed={visible} title={visible ? "Hide curve" : "Show curve"} onClick={() => setVisible(id, !visible)}>
            {visible ? <Eye /> : <EyeOff />}
          </Button>
          <Button variant="ghost" size="icon" className="delete-equation" aria-label={`Delete ${equationLabel}`} title="Delete equation" onClick={() => deleteEquation(id)}><Trash2 /></Button>
        </div>
      </div>
      <div className="equation-body">
        <Input className="equation-input" ref={inputRef} id={sourceId} maxLength={MAX_EXPRESSION_LENGTH}
          value={source} placeholder="y = sin(x)" autoComplete="off" spellCheck={false} autoCapitalize="off"
          aria-invalid={expression.kind === "error"} aria-describedby={expression.kind === "error" ? feedbackId : undefined}
          onChange={(event) => setSource(id, event.target.value)} />
        {preview && <div className="expression-preview" dangerouslySetInnerHTML={{ __html: preview }} />}
        {expression.kind === "error" && (
          <div className="equation-error" id={feedbackId} role="status"><CircleAlert size={15} /><span>{expression.message}</span></div>
        )}
        {expression.kind === "empty" && <p className="equation-hint">Use x as the input. Try <code>a*sin(x)</code> to add a slider.</p>}
        {expression.kind !== "empty" && parameters.length > 0 && (
          <div className="parameters">
            <div className="parameter-heading">
              <span>Parameters</span>
              <Button variant="ghost" className="reset-parameters" aria-label={`Reset parameters for ${equationLabel}`} onClick={() => resetParameters(id)}><RotateCcw /> Reset</Button>
            </div>
            {parameters.map((name) => sliders[name] && <Parameter key={name} id={id} name={name} equationLabel={equationLabel} slider={sliders[name]} />)}
          </div>
        )}
      </div>
    </article>
  );
});

export function EquationPanel() {
  const equations = useWorkspace((state) => state.equations);
  const addEquation = useWorkspace((state) => state.addEquation);
  const [focusId, setFocusId] = useState<string | null>(null);
  const templateSelected = useRef(false);

  function append(template?: EquationTemplate) {
    setFocusId(addEquation(template));
  }

  return (
    <aside className="equation-panel" aria-labelledby="equations-heading">
      <div className="editor-header">
        <h2 id="equations-heading">Equations</h2>
        <div className="editor-actions">
          <Button className="add-equation" variant="primary" onClick={() => append()}><Plus /> Add equation</Button>
          <Menu modal={false}>
            <MenuTrigger asChild><Button className="templates-trigger"><BookOpen /> Templates <ChevronDown className="menu-chevron" /></Button></MenuTrigger>
            <MenuContent align="end" className="template-menu" aria-label="Equation templates" onCloseAutoFocus={(event) => {
              if (templateSelected.current) event.preventDefault();
              templateSelected.current = false;
            }}>
              {templates.map((template) => (
                <MenuItem className="template-option" key={template.name} onSelect={() => {
                  templateSelected.current = true;
                  append(template);
                }}>
                  <span>{template.name}</span>
                  <code>{template.source}</code>
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
        </div>
      </div>
      <div className="equation-list">
        {equations.map((equation, index) => <EquationCard key={equation.id} equation={equation} index={index} focusId={focusId} />)}
        {equations.length === 0 && (
          <div className="editor-empty">
            <h3>No equations yet</h3>
            <p>Add an equation or choose a template to start plotting.</p>
          </div>
        )}
      </div>
    </aside>
  );
}
