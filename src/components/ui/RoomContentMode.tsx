'use client';
import { createContext, useContext } from 'react';
import type { ContentMode } from '@/lib/types';

export const ContentModeContext=createContext<ContentMode>('clean');
export function useMatureMode(){return useContext(ContentModeContext)==='mature';}

export function RoomModeSetting({onChange}:{onChange:(mode:ContentMode)=>void}){
  const mode=useContext(ContentModeContext);
  return <label className="room-mode-setting">Room mode
    <select aria-label="Room content mode" value={mode} onChange={e=>onChange(e.target.value as ContentMode)}>
      <option value="clean">Clean · Family</option>
      <option value="mature">Mature · Blood &amp; combat</option>
    </select>
  </label>;
}
