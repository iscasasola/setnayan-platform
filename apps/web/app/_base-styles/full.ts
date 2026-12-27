'use client';
/*
  THE FULL STYLESHEET — every area of the app except the public pages, which load `./public`.
  Each area's outermost layout has this as its FIRST import (nothing to draw): a later sheet (the front door's, a page's
  own) must come after it to win. It is a client module at this path because Next lists a layout's client modules by
  path and its plain CSS imports after them; `_base-styles` sorts ahead of `_components`.
  The nine small sheets below always follow the main one. Guard: lib/every-area-loads-one-main-sheet.test.ts.
*/
import '../globals.css';
import './after-main';

export const MAIN_SHEET = 'full';
