import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowRight,
  Command,
  Sparkles,
  X,
  RotateCcw,
} from 'lucide-react';
import { askWorkspace, type WorkspaceAnswer } from '../services/api';
import './workspace-chat.css';

type Turn = { message: string; answer: WorkspaceAnswer };
type Props = {
  initial: string;
  demo: boolean;
  close: () => void;
  commands: () => void;
  pick: (answer: WorkspaceAnswer, message: string) => void;
  label: (answer: WorkspaceAnswer) => string;
};

export function WorkspaceChat({
  initial,
  demo,
  close,
  commands,
  pick,
  label,
}: Props) {
  const [text, setText] = useState(initial);
  const [turns, update] = useState<Turn[]>([]);
  const [pending, setPending] = useState('');
  const [error, fail] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const isDesk = ['#operations-desk', '#cases', '#ops-desk', '#desk'].includes(
    location.hash,
  );
  const account =
    [...turns].reverse().find((t) => t.answer.account)?.answer.account ||
    new URLSearchParams(location.search).get('account') ||
    '';
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
    if (!pending) field.current?.focus();
  }, [turns, pending, error]);
  async function ask(value: string) {
    const message = value.trim();
    if (!message || pending || demo) return;
    setPending(message);
    setText('');
    fail('');
    try {
      const answer = await askWorkspace(
        message,
        turns.at(-1)?.message || '',
        account,
      );
      update((t) => [...t.slice(-19), { message, answer }]);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not reach the workspace.');
      setText(message);
    } finally {
      setPending('');
    }
  }
  return (
    <div className="dm-conversation">
      <header>
        <Sparkles size={17} /> Workspace assistant
        <button onClick={commands}>
          <Command size={14} /> Commands
        </button>
        {!!turns.length && (
          <button
            aria-label="Clear conversation"
            disabled={!!pending}
            onClick={() => {
              update([]);
              fail('');
              setText('');
            }}
          >
            <RotateCcw size={16} />
          </button>
        )}
        <button aria-label="Close assistant" onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div
        ref={scroll}
        className="dm-transcript"
        role="log"
        aria-label="Conversation"
      >
        {!turns.length && !pending && (
          <section>
            <h2>What needs attention?</h2>
            <p>
              {demo
                ? 'Sample mode is read-only. Exit sample mode to ask about workspace data.'
                : 'Ask about a score, check a connection or prepare a playbook. You review each action before it runs.'}
            </p>
            {!demo &&
              [
                ...(isDesk
                  ? ['Which cases need review?', 'Which cases failed?']
                  : [
                      account
                        ? 'Explain the score for ' + account
                        : 'Summarize my workspace',
                      'Which accounts have no buying group coverage?',
                    ]),
                'Review data bridges',
                'Draft a Marketo nurture strategy',
              ].map((q) => (
                <button key={q} onClick={() => ask(q)}>
                  {q}
                  <ArrowRight size={14} />
                </button>
              ))}
          </section>
        )}
        {turns.map(({ message, answer }, i) => (
          <div className="dm-turn" key={i}>
            <p className="dm-question">{message}</p>
            <div className="dm-reply">
              <Sparkles size={15} />
              <div>
                {answer.reply}
                {answer.lines?.map((line, j) => (
                  <div key={j} className="dm-fact">
                    {line}
                  </div>
                ))}
                {label(answer) && (
                  <button
                    disabled={!!pending}
                    onClick={() => pick(answer, message)}
                  >
                    {label(answer)}
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        {pending && (
          <>
            <p className="dm-question">{pending}</p>
            <p role="status">Checking the workspace…</p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      {!demo && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(text);
          }}
        >
          <textarea
            ref={field}
            rows={2}
            maxLength={800}
            aria-label="Ask the workspace"
            placeholder="Ask a question or describe a task…"
            value={text}
            disabled={!!pending}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void ask(text);
              }
            }}
          />
          <button
            type="submit"
            aria-label="Send question"
            disabled={!text.trim() || !!pending}
          >
            <ArrowUp size={17} />
          </button>
        </form>
      )}
      <small>
        {account || 'Entire workspace'} · Session only · Esc to close
      </small>
    </div>
  );
}
