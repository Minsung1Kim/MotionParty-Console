"use client";
import { ArcadeIcon } from "@/components/ui/ArcadeIcon";
import React, { useEffect, useState, useRef } from "react";
import type { AnglerWorldState } from "@/lib/types";
type Props = {
  angler?: AnglerWorldState;
  enabled: boolean;
  power: React.MutableRefObject<number>;
  charging: React.MutableRefObject<boolean>;
  onCast: () => void;
  onJig: () => void;
  onHook: () => void;
  onReel: (n: number) => void;
  onAim: (n: number) => void;
};
export function FishingDeck({
  angler: a,
  enabled,
  power,
  charging,
  onCast,
  onJig,
  onHook,
  onReel,
  onAim,
}: Props) {
  const [distance, setDistance] = useState(4),
    [aim, setAim] = useState(0);
  const reel = useRef(onReel);
  reel.current = onReel;
  useEffect(() => {
    const timer = setInterval(
      () => setDistance(Math.round((4 + power.current * 30) * 10) / 10),
      100,
    );
    const cancel = () => {
      charging.current = false;
      reel.current(0);
    };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      clearInterval(timer);
      cancel();
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
    };
  }, [power, charging]);
  useEffect(() => {
    charging.current = false;
    onReel(0);
  }, [enabled, a?.state]);
  const state = a?.state ?? "IDLE";
  const button =
    "border-[3px] border-black shadow-[3px_3px_0_#000] font-black rounded-lg touch-none select-none active:translate-y-0.5 active:shadow-none";
  const hold = (value: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onReel(value);
    },
    onPointerUp: () => onReel(0),
    onPointerCancel: () => onReel(0),
    onLostPointerCapture: () => onReel(0),
  });
  return (
    <div
      className="h-full min-h-0 flex flex-col gap-2 p-3 text-black bg-[#FFFDF7] overflow-y-auto"
      data-testid="fishing-deck"
    >
      <div className="flex justify-between font-mono text-[11px] font-bold">
        <span>BEST 3 • {a?.score ?? 0} PTS</span>
        <span>{state}</span>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {[0, 1, 2].map((i) => {
          const c = a?.bestCatches?.[i];
          return (
            <div
              key={i}
              className="border-2 border-black bg-white p-1 text-center font-mono text-[10px] leading-tight"
            >
              {c ? (
                <>
                  <b>{c.name}</b>
                  <br />
                  {c.weight} lb · {c.points} pts
                </>
              ) : (
                <span>— TROPHY {i + 1} —</span>
              )}
            </div>
          );
        })}
      </div>
      <p
        role="status"
        className="text-center text-xs font-bold min-h-8 flex items-center justify-center"
      >
        {!enabled
          ? a
            ? "GET READY…"
            : "SPECTATING • NEXT ROUND SOON"
          : (a?.message ?? "HOLD CAST TO CHOOSE YOUR DISTANCE")}
      </p>
      {(state === "IDLE" || state === "CASTING") && (
        <>
          <label className="font-mono text-[11px] font-bold">
            AIM LEFT / RIGHT
            <input
              aria-label="Cast aim"
              type="range"
              min="-1"
              max="1"
              step="0.01"
              value={aim}
              onChange={(e) => {
                const v = Number(e.target.value);
                setAim(v);
                onAim(v);
              }}
              className="w-full h-8 accent-[#00C2FF]"
            />
          </label>
          <button
            disabled={!enabled || state !== "IDLE"}
            className={`${button} flex-1 min-h-16 bg-[#00C2FF] text-xl`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              power.current = 0;
              charging.current = true;
            }}
            onPointerUp={() => {
              if (charging.current) {
                charging.current = false;
                onCast();
              }
            }}
            onPointerCancel={() => {
              charging.current = false;
            }}
            onLostPointerCapture={() => {
              charging.current = false;
            }}
          >
            HOLD CAST • {distance.toFixed(1)}m<br />
            <small className="text-xs">RELEASE TO CAST</small>
          </button>
        </>
      )}
      {state === "WAITING" && (
        <div className="grid grid-cols-2 gap-3 flex-1 min-h-20">
          <button
            disabled={!enabled}
            className={`${button} bg-[#FFD600]`}
            onClick={onJig}
          >
            JIG ONCE
            <br />
            <small>then pause 1 sec</small>
          </button>
          <button
            disabled={!enabled}
            className={`${button} bg-[#00C2FF]`}
            {...hold(1)}
          >
            HOLD RETRIEVE
            <br />
            <small>gentle lure movement</small>
          </button>
        </div>
      )}
      {state === "BITE" && (
        <button
          className={`${button} flex-1 min-h-20 bg-[#FF1493] text-2xl`}
          onClick={onHook}
        >
          BITE! YANK NOW!
        </button>
      )}
      {state === "REELING" && (
        <>
          <div className="font-mono text-[11px] font-bold flex justify-between">
            <span>LINE TENSION</span>
            <span>{Math.round((a?.tension ?? 0) * 100)}%</span>
          </div>
          <div className="h-4 border-2 border-black bg-white">
            <div
              className={`h-full ${(a?.tension ?? 0) > 0.75 ? "bg-[#FF4D00]" : "bg-[#00E676]"}`}
              style={{ width: `${(a?.tension ?? 0) * 100}%` }}
            />
          </div>
          <progress
            aria-label="Catch progress"
            className="w-full h-2 accent-[#00C2FF]"
            value={a?.reelProgress ?? 0}
            max="1"
          />
          <label className="text-center font-mono text-xs font-bold">
            {(a?.fishPullAngle ?? 0) > 0
              ? <><ArcadeIcon name="left" /> COUNTER LEFT</>
              : <>COUNTER RIGHT <ArcadeIcon name="right" /></>}
            <input
              aria-label="Rod counter pull"
              className="w-full h-7 accent-[#00C2FF]"
              type="range"
              min="-1"
              max="1"
              step=".01"
              value={aim}
              onChange={(e) => {
                const v = Number(e.target.value);
                setAim(v);
                onAim(v);
              }}
            />
          </label>
          <button
            className={`${button} flex-1 min-h-14 ${a?.isSurging ? "bg-[#FF4D00]" : a?.surgeWarning ? "bg-[#FFD600]" : "bg-[#00E676]"}`}
            {...hold(1)}
          >
            {a?.isSurging
              ? "RELEASE — POWER RUN!"
              : a?.surgeWarning
                ? "SURGE COMING — RELEASE"
                : "HOLD REEL"}
          </button>
        </>
      )}
      {state === "CAUGHT" && (
        <div className="flex-1 border-[3px] border-black bg-[#FFD600] p-3 text-center flex flex-col items-center justify-center gap-2">
          <ArcadeIcon name="trophy" size={24} className="w-8 h-8" />
          <b className="text-xl">{a?.lastCatch?.name}</b>
          <p className="font-mono">
            {a?.lastCatch?.weight} lb · {a?.lastCatch?.sizeTier}
          </p>
          <b>{a?.lastCatch?.points} POINTS</b>
        </div>
      )}
      <p className="text-[10px] font-mono text-center">
        REEDS 4–10m · COVER 12–24m · DEEP 25–34m
      </p>
    </div>
  );
}
