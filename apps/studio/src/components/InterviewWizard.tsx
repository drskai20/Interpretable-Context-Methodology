import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleDashed, Sparkles } from 'lucide-react';
import { INTERVIEW_SECTIONS, type BrandKit } from '@fold/core';
import { useApp } from '../context/AppContext';
import { api, type InterviewPayload } from '../lib/api';
import { cx } from '../lib/format';
import { CompletenessRing, Modal, Spinner } from './ui';

type Sections = typeof INTERVIEW_SECTIONS;

export function InterviewWizard({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: (brand: BrandKit) => void;
}) {
  const { slug, toast, refreshWorkspaces } = useApp();
  const [payload, setPayload] = useState<InterviewPayload | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!open || !slug) return;
    let cancelled = false;
    setLoading(true);
    setError(undefined);
    api.interview
      .get(slug)
      .then((data) => {
        if (cancelled) return;
        setPayload(data);
        setAnswers(data.answers);
        const firstIncomplete = INTERVIEW_SECTIONS.findIndex((section) =>
          data.questions.some(
            (question) => question.section === section && !data.answers[question.field]?.trim(),
          ),
        );
        setStep(firstIncomplete >= 0 ? firstIncomplete : 0);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, slug]);

  const sections = useMemo<Sections>(() => INTERVIEW_SECTIONS, []);
  const questions = payload?.questions ?? [];
  const currentSection = sections[step] ?? 'Identity';
  const sectionQuestions = questions.filter((question) => question.section === currentSection);
  const answered = questions.filter((question) => answers[question.field]?.trim()).length;
  const requiredMissing = questions.filter(
    (question) => question.required && !answers[question.field]?.trim(),
  );

  const setAnswer = (field: string, value: string) =>
    setAnswers((current) => ({ ...current, [field]: value }));

  const save = async () => {
    if (!slug) return;
    setSaving(true);
    try {
      const result = await api.interview.save(slug, answers);
      toast({
        tone: 'success',
        title: 'Interview saved',
        message: `The kit is ${result.completeness}% complete · ${result.gaps.length} open question${result.gaps.length === 1 ? '' : 's'}.`,
      });
      await refreshWorkspaces();
      onSaved?.(result.brand);
      onClose();
    } catch (err) {
      toast({ tone: 'error', title: 'Could not save the interview', message: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const next = () => setStep((current) => Math.min(sections.length - 1, current + 1));
  const previous = () => setStep((current) => Math.max(0, current - 1));

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={
        <span>
          The founder <em className="italic text-rust">interview</em>
        </span>
      }
      subtitle="Every answer becomes part of the kit. Unanswered questions stay visible as gaps, not hidden assumptions."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CompletenessRing value={payload?.completeness ?? 0} size={34} stroke={3} showLabel={false} />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-espresso/60">
                {answered} of {questions.length} answered
              </p>
              <p className="font-mono text-[9px] text-muted">
                {requiredMissing.length
                  ? `${requiredMissing.length} required still open`
                  : 'All required answers captured'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={previous} disabled={step === 0} className="btn-ghost px-3 py-2 text-[12px]">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            {step < sections.length - 1 ? (
              <button type="button" onClick={next} className="btn-primary px-4 py-2 text-[12px]">
                Next <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button type="button" onClick={save} disabled={saving} className="btn-primary px-4 py-2 text-[12px]">
                {saving ? <Spinner /> : <Check className="h-3.5 w-3.5" />} Save answers
              </button>
            )}
          </div>
        </div>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-[13px] text-muted">
          <Spinner /> Reading the interview from the folder…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rust/30 bg-rust/5 p-5 text-[13px] text-rust">{error}</div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-[160px_1fr]">
          <nav className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto sm:mx-0 sm:flex-col">
            {sections.map((section, index) => {
              const sectionQuestionsList = questions.filter((question) => question.section === section);
              const done = sectionQuestionsList.every(
                (question) => !question.required || answers[question.field]?.trim(),
              );
              const answeredCount = sectionQuestionsList.filter((question) =>
                answers[question.field]?.trim(),
              ).length;
              return (
                <button
                  key={section}
                  type="button"
                  onClick={() => setStep(index)}
                  className={cx(
                    'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] transition-colors',
                    step === index
                      ? 'bg-espresso text-bone'
                      : 'text-espresso/65 hover:bg-espresso/5',
                  )}
                >
                  {done && answeredCount > 0 ? (
                    <Check className={cx('h-3.5 w-3.5', step === index ? 'text-marigold' : 'text-teal')} />
                  ) : (
                    <CircleDashed className="h-3.5 w-3.5 opacity-50" />
                  )}
                  <span className="flex-1">{section}</span>
                  <span className="font-mono text-[9px] opacity-60">
                    {answeredCount}/{sectionQuestionsList.length}
                  </span>
                </button>
              );
            })}
            <div className="mt-3 hidden rounded-lg border border-espresso/12 bg-bone/60 p-3 sm:block">
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Open gaps</p>
              <p className="mt-1.5 font-display text-2xl leading-none text-rust">{payload?.gaps.length ?? 0}</p>
              <p className="mt-1.5 text-[10.5px] leading-snug text-muted">
                Gaps are shown on the brand page, not buried in a prompt.
              </p>
            </div>
          </nav>

          <div className="min-w-0">
            <div className="flex items-center justify-between border-b border-espresso/12 pb-3">
              <div>
                <p className="eyebrow">Section {String(step + 1).padStart(2, '0')}</p>
                <h3 className="display mt-1 text-2xl">{currentSection}</h3>
              </div>
              <button type="button" onClick={save} disabled={saving} className="btn-soft px-3 py-1.5 text-[11px]">
                {saving ? <Spinner className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />} Save & close
              </button>
            </div>

            <div className="mt-5 space-y-6">
              {sectionQuestions.map((question, index) => (
                <div key={question.id}>
                  <label htmlFor={`q-${question.id}`} className="flex items-start justify-between gap-3">
                    <span className="text-[13.5px] font-medium leading-snug">
                      <span className="mr-2 font-mono text-[10px] text-muted">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {question.question}
                      {question.required && <span className="ml-1 text-rust">*</span>}
                    </span>
                  </label>
                  <p className="mb-2 mt-1 text-[11.5px] leading-relaxed text-muted">{question.hint}</p>
                  {question.type === 'text' ? (
                    <input
                      id={`q-${question.id}`}
                      className="field"
                      value={answers[question.field] ?? ''}
                      placeholder={question.placeholder}
                      onChange={(event) => setAnswer(question.field, event.target.value)}
                    />
                  ) : (
                    <textarea
                      id={`q-${question.id}`}
                      className="field resize-y"
                      rows={question.type === 'longtext' ? 4 : 3}
                      value={answers[question.field] ?? ''}
                      placeholder={question.placeholder}
                      onChange={(event) => setAnswer(question.field, event.target.value)}
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="mt-7 flex items-center justify-between border-t border-espresso/12 pt-4 text-[11px] text-muted">
              <button type="button" onClick={previous} disabled={step === 0} className="link disabled:opacity-40">
                ← Previous
              </button>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em]">
                {step + 1} / {sections.length}
              </span>
              {step < sections.length - 1 ? (
                <button type="button" onClick={next} className="link">
                  Next →
                </button>
              ) : (
                <button type="button" onClick={save} disabled={saving} className="link">
                  Finish
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
