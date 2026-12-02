'use client';
import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '@/lib/accessibility';
import { CartridgeIdentity } from '../ui/CartridgeIdentity';
import { ArcadeIcon } from '../ui/ArcadeIcon';
import { soundEngine } from '@/lib/sound';

import { lessons } from '@/lib/tutorial';
export function ControllerTutorial({
  gameId,
  open,
  onClose,
  onOpen,
  onCalibrate,
  steer,
  motionStatus,
  requiredStep,
  onAdvance,
}: {
  requiredStep?: number;
  onAdvance?: () => void;
  gameId: string;
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
  onCalibrate: () => void;
  steer: number;
  motionStatus: string;
}) {
  const [practiceStep, setStep] = useState(0),
    [value, setValue] = useState(0),
    [left, setLeft] = useState(false),
    [right, setRight] = useState(false),
    [ready, setReady] = useState(false),
    [feedback, setFeedback] = useState(''),
    [reels, setReels] = useState(0);
  const step = requiredStep ?? practiceStep;
  const advancing = useRef(false);
  const hold = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const list = lessons[gameId] ?? [],
    lesson = list[step];
  useEffect(() => {
    setStep(0);
  }, [gameId, open]);
  useEffect(() => {
    advancing.current = false;
    setLeft(false);
    setRight(false);
    setReady(false);
    setValue(0);
    setReels(0);
    setFeedback('');
    clearTimeout(timer.current);
    if (lesson?.kind === 'bite') timer.current = setTimeout(() => setReady(true), 1400);
    return () => clearTimeout(timer.current);
  }, [step, open, gameId, lesson?.kind]);
  useEffect(() => {
    if (open && lesson?.kind === 'steer') {
      if (steer < -0.35) setLeft(true);
      if (steer > 0.35) setRight(true);
    }
  }, [steer, open, lesson?.kind]);
  function finish() {
    if (advancing.current) return;
    advancing.current = true;
    setFeedback('NICE!');
    soundEngine?.playReelTick();
    if (!prefersReducedMotion()) navigator.vibrate?.(20);
    timer.current = setTimeout(
      () => (requiredStep === undefined ? setStep((s) => s + 1) : onAdvance?.()),
      280,
    );
  }
  if (!list.length) return null;
  if (!open)
    return (
      <button
        className="absolute left-2 top-12 z-[100] border-2 border-black bg-[#FFFDF7] px-2 py-1 font-black text-xs"
        onClick={onOpen}
      >
        <ArcadeIcon name="gamepad" size={14} /> PRACTICE
      </button>
    );
  const done = step >= list.length;
  return (
    <section
      role="dialog"
      aria-label="Controller practice"
      className="absolute inset-0 z-[300] bg-[#FFFDF7] flex flex-col p-3 gap-2 overflow-auto"
    >
      <CartridgeIdentity gameId={gameId} compact />
      <div className="flex justify-between text-[11px] font-mono">
        <span>
          {requiredStep === undefined ? 'LOCAL PRACTICE' : 'CONTROLLER TUTORIAL'} ·{' '}
          {Math.min(step + 1, list.length)}/{list.length}
        </span>
        {requiredStep === undefined && (
          <button className="underline p-1" onClick={onClose}>
            SKIP
          </button>
        )}
      </div>
      <progress className="w-full h-2" value={step} max={list.length} />
      <div className="flex-1 flex flex-col justify-center gap-3">
        <h3 className="font-black text-2xl">{done ? 'READY TO PLAY' : lesson.title}</h3>
        <p className="text-sm">{done ? 'Confirm when you’re ready to play.' : lesson.hint}</p>
        <p className="font-mono text-[10px]">
          MOTION:{' '}
          {motionStatus === 'active'
            ? 'READY'
            : motionStatus === 'denied'
              ? 'PERMISSION DENIED · TOUCH READY'
              : motionStatus === 'insecure_http'
                ? 'HTTPS REQUIRED · TOUCH READY'
                : motionStatus === 'unsupported'
                  ? 'UNAVAILABLE · TOUCH READY'
                  : 'OPTIONAL · TOUCH READY'}
        </p>
        {!done && lesson.kind === 'calibrate' && (
          <div className="grid grid-cols-2 gap-2">
            <button
              className="practice-button"
              onClick={() => {
                onCalibrate();
                finish();
              }}
            >
              CALIBRATE
            </button>
            <button className="practice-button" onClick={finish}>
              USE TOUCH
            </button>
          </div>
        )}
        {!done && lesson.kind === 'steer' && (
          <>
            <input
              aria-label="Practice steering"
              type="range"
              min="-1"
              max="1"
              step=".1"
              value={value}
              onChange={(e) => {
                const v = +e.target.value;
                setValue(v);
                if (v < -0.35) setLeft(true);
                if (v > 0.35) setRight(true);
              }}
            />
            <p className="font-mono text-sm">
              LEFT {left ? 'OK' : '—'} / RIGHT {right ? 'OK' : '—'}
            </p>
            <button disabled={!left || !right} className="practice-button" onClick={finish}>
              STEERING READY
            </button>
          </>
        )}
        {!done && ['gas', 'brake', 'drift', 'cast', 'draw', 'roll'].includes(lesson.kind) && (
          <button
            className="practice-button touch-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              hold.current = performance.now();
              setReady(false);
              timer.current = setTimeout(() => setReady(true), 650);
            }}
            onPointerCancel={() => {
              clearTimeout(timer.current);
              setReady(false);
            }}
            onPointerUp={() => {
              clearTimeout(timer.current);
              if (performance.now() - hold.current >= 650) finish();
              else setFeedback('HOLD A LITTLE LONGER');
            }}
          >
            {ready ? 'CHARGED · RELEASE' : 'HOLD ' + lesson.kind.toUpperCase()}
          </button>
        )}
        {!done && lesson.kind === 'bite' && (
          <button className="practice-button" disabled={!ready} onClick={finish}>
            {ready ? 'BITE! STRIKE WINDOW OPEN' : 'WAITING FOR A BITE…'}
          </button>
        )}
        {!done && ['hook', 'item', 'hop', 'toss', 'swing', 'dive'].includes(lesson.kind) && (
          <button className="practice-button" onClick={finish}>
            {lesson.kind.toUpperCase()}
          </button>
        )}
        {!done && lesson.kind === 'reel' && (
          <>
            <div className="border-2 border-black p-2 font-mono text-sm">
              {reels === 2 ? 'DANGER · EASE OFF' : reels === 3 ? 'SAFE · REEL TO LAND' : 'SAFE · REEL'}
              <progress className="block w-full" max={4} value={reels} />
            </div>
            <button
              className="practice-button"
              onClick={() => {
                if (reels === 2) {
                  setFeedback('TENSION FALLING');
                  setReady(true);
                  timer.current = setTimeout(() => {
                    setReels(3);
                    setReady(false);
                  }, 900);
                } else if (reels === 3) finish();
                else setReels((n) => n + 1);
              }}
              disabled={ready}
            >
              {reels === 2 ? 'EASE OFF' : 'REEL'}
            </button>
          </>
        )}
        {done && (
          <button
            className="practice-button"
            onClick={() => (requiredStep === undefined ? onClose() : onAdvance?.())}
          >
            {requiredStep === undefined ? 'BACK TO GAME' : 'I’M READY'}
          </button>
        )}
        <p role="status" className="h-5 font-mono text-xs font-bold">
          {feedback}
        </p>
      </div>
      <p className="text-[10px] font-mono">
        {requiredStep === undefined
          ? 'Only your controls are in practice.'
          : 'The game waits until every connected player is ready.'}
      </p>
    </section>
  );
}
