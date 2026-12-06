import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock3,
  Gamepad2,
  Layers3,
  Lightbulb,
  Mic,
  Palette,
  Puzzle,
  Rotate3D,
  Settings2,
  Sparkles,
  Trophy,
  WandSparkles,
  X,
  type LucideIcon,
} from 'lucide-react';

type GuideVisual =
  | 'dashboard'
  | 'puzzle'
  | 'moves'
  | 'solve'
  | 'camera'
  | 'color'
  | 'formulas'
  | 'ai'
  | 'progress'
  | 'appearance'
  | 'settings'
  | 'mobile'
  | 'workflow';

interface GuidePoint {
  label: string;
  description: string;
}

interface GuideChapter {
  id: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  visual: GuideVisual;
  points: GuidePoint[];
  tip?: string;
}

const CHAPTERS: GuideChapter[] = [
  {
    id: 'welcome',
    shortTitle: 'Overview',
    title: 'Welcome to KUBIK',
    subtitle: 'প্রথমে main screen-এর অংশগুলো চিনে নাও। এই guide-টি তুমি পরে Menu থেকেও খুলতে পারবে।',
    icon: BookOpen,
    visual: 'dashboard',
    points: [
      { label: '3D Puzzle Stage', description: 'মাঝখানের puzzle-টি হলো তোমার live 3D workspace। ফাঁকা জায়গায় drag করলে camera view ঘোরে; puzzle-এর face ধরে drag করলে play mode-এ layer turn করা যায়।' },
      { label: 'Timer & Move Counter', description: 'উপরে elapsed time, move count এবং TPS (প্রতি সেকেন্ডে move) দেখা যায়। Rank badge, day/week streak ও XP-তে চাপ দিলে Quests & Stats খুলবে।' },
      { label: 'Quick Actions', description: 'উপরে ডান পাশে Menu, Camera Mode, Color Mode, AI এবং Microphone shortcut আছে।' },
      { label: 'Control Dock', description: 'নিচের dock থেকে puzzle বাছাই, scramble, solve, manual turn ও scene options নিয়ন্ত্রণ করবে। Mobile-এ এগুলো Play / Puzzle / Arena tab-এ ভাগ করা।' },
    ],
    tip: 'প্রথমে একটি 3×3 Cube বেছে নিয়ে Scramble চাপো। তারপর puzzle-টি নিজে ঘুরিয়ে দেখো।',
  },
  {
    id: 'puzzle',
    shortTitle: 'Puzzle Setup',
    title: 'Choose Puzzle & Size',
    subtitle: 'একই workspace-এ একাধিক puzzle family এবং grid size ব্যবহার করা যায়।',
    icon: Puzzle,
    visual: 'puzzle',
    points: [
      { label: 'Puzzle Family', description: 'Cube, Mirror Cube, Pyraminx, Megaminx, Skewb অথবা Axis Cube নির্বাচন করো।' },
      { label: 'Grid Size', description: 'সব supported grid family-তে 2×2 থেকে 10×10 পর্যন্ত size পাওয়া যায়।' },
      { label: 'Slice Depth', description: 'যেসব puzzle-এ একাধিক layer আছে, সেখানে Outer / Middle / Slice depth নির্বাচন করে বাইরের বা ভেতরের layer turn করতে পারো।' },
      { label: 'Move Pad', description: 'R, L, U, D, F, B-এর মতো notation button চাপলে সংশ্লিষ্ট face/layer move animate হয়। Depth বদলালে inner-slice notation-ও বদলায়।' },
    ],
    tip: 'বড় cube-এ আগে Slice depth দেখে নাও; ভুল depth নির্বাচন করলে অন্য layer ঘুরতে পারে।',
  },
  {
    id: 'moves',
    shortTitle: '3D Controls',
    title: 'Rotate the View & Turn Pieces',
    subtitle: 'Camera orbit আর puzzle move—দুটো আলাদা interaction।',
    icon: Rotate3D,
    visual: 'moves',
    points: [
      { label: 'Rotate the 3D view', description: 'Puzzle-এর বাইরে খালি arena অংশে drag করো। এতে camera orbit করবে, puzzle state বদলাবে না।' },
      { label: 'Turn a layer directly', description: 'Play mode-এ puzzle-এর sticker/face-এর ওপর থেকে swipe/drag করলে সেই layer turn হবে। ছোট swipe না দিয়ে পরিষ্কার direction-এ drag করো।' },
      { label: 'Manual move buttons', description: 'Desktop/tablet-এ bottom-left move pad ব্যবহার করতে পারো। Mobile-এ Puzzle tab-এর controls ব্যবহার করো।' },
      { label: 'Camera presets', description: 'Tools popover থেকে Iso, Front অথবা Top view নির্বাচন করে নির্দিষ্ট angle-এ ফিরে যেতে পারো।' },
    ],
    tip: 'Color Mode বা Inspection Mode-এ puzzle drag করলে layer turn হবে না—সেখানে drag মূলত view ঘোরায়।',
  },
  {
    id: 'solve',
    shortTitle: 'Scramble & Solve',
    title: 'Practice, Scramble & Solve',
    subtitle: 'নিজে solve করো, solver-এর ধাপ দেখো, অথবা পুরো solve animation চালাও।',
    icon: WandSparkles,
    visual: 'solve',
    points: [
      { label: 'Light / Medium / Hard', description: 'Scramble করার আগে difficulty বেছে নাও। এটি generated scramble-এর intensity নিয়ন্ত্রণ করে।' },
      { label: 'Scramble', description: 'Puzzle-কে নতুন scrambled state-এ নিয়ে যায় এবং scramble sequence দেখাতে পারে। Practice শুরু করার সাধারণ উপায় এটি।' },
      { label: 'Auto-Solve', description: 'Beginner, Medium অথবা Advance বেছে নিলে পুরো solve plan animated move হিসেবে চালায়। modal-এ আনুমানিক step ও সময় দেখায়।' },
      { label: 'Step', description: 'Solver-এর পরবর্তী move/step একবারে চালায়। একেকটি ধাপ বুঝে নিতে বারবার চাপতে পারো।' },
      { label: 'Undo & Reset', description: 'Undo আগের manual move ফিরিয়ে নেয় (যখন available থাকে)। Reset puzzle-কে solved অবস্থায় ফিরিয়ে দেয়।' },
      { label: 'Speed', description: 'Tools popover-এর Speed slider auto-solver/scrambler animation-এর গতি বদলায়।' },
    ],
    tip: 'একটি নতুন scramble তৈরি হওয়ার পর Auto-Solve বা Step ব্যবহার করো। Solved অবস্থায় solve assist button inactive থাকতে পারে।',
  },
  {
    id: 'camera',
    shortTitle: 'Camera Scan',
    title: 'Scan a Physical Puzzle',
    subtitle: 'Camera Mode দিয়ে বাস্তব puzzle-এর face গুলো ধারাবাহিকভাবে scan করে 3D preview/solve workflow-তে পাঠাও।',
    icon: Camera,
    visual: 'camera',
    points: [
      { label: 'Choose family & size', description: 'Camera Mode খুলে তোমার হাতে থাকা physical puzzle-এর family এবং size ঠিক করো।' },
      { label: 'Align the requested face', description: 'Camera frame-এ যে face দেখাতে বলা হচ্ছে সেটি পরিষ্কারভাবে রাখো। Guided strip-এ কোন face scan হচ্ছে এবং কয়টি confirm হয়েছে দেখা যায়।' },
      { label: 'Offline color detection', description: 'Camera frame ও sticker-এর রং এই device-এর browser-এই বিশ্লেষণ হয়। Scanner-এর জন্য image কোনো AI server-এ upload করা হয় না; internet ছাড়াও scan করা যায়, তবে app আগে load হওয়া ও camera permission থাকা প্রয়োজন।' },
      { label: 'Improve the image', description: 'Frame: Close-Up / Standard / Far দিয়ে reticle-এর framing বদলাও। White Balance calibration, Auto-Boost, camera Front/Rear switch এবং device support করলে Flash ব্যবহার করো।' },
      { label: 'Confirm every face', description: 'Prompt অনুযায়ী puzzle ঘুরিয়ে একে একে face scan/confirm করো। সব face হলে app color/center validation দেখায়; ভুল থাকলে সংশ্লিষ্ট face-এ ফিরে ঠিক করো।' },
      { label: 'No camera?', description: 'Camera unavailable হলে Retry Camera, Photo Upload বা Load Sample Face ব্যবহার করা যায়। Sample Face শুধু feature পরীক্ষা করার জন্য।' },
      { label: 'Choose what to do next', description: 'Scanned puzzle inspect করার পর Auto Solve, Self Solve অথবা Guided Solve বেছে নেওয়া যায়। Self Solve-এ নিজে move করবে; Guided Solve-এ next move prompt পাবে।' },
    ],
    tip: 'ভালো আলো, কম glare এবং স্থির camera সবচেয়ে জরুরি। Sticker ঢেকে গেলে বা রং ভুল পড়লে scan-টি যাচাই না করে solve শুরু কোরো না।',
  },
  {
    id: 'color',
    shortTitle: 'Color Mode',
    title: 'Build a Puzzle State Manually',
    subtitle: 'Camera scan ঠিকমতো না হলে, অথবা নিজে sticker state বসাতে চাইলে Color Mode ব্যবহার করো।',
    icon: Palette,
    visual: 'color',
    points: [
      { label: 'Select a face', description: 'উপরের face chips বা Previous / Next Face দিয়ে 3D puzzle-এর যে face রং করবে সেটি বেছে নাও।' },
      { label: 'Choose a color', description: 'ডান পাশের palette থেকে রং নির্বাচন করো। Custom Color দিয়ে color picker অথবা HEX code লিখে নিজের রং যোগ করতে পারো।' },
      { label: 'Paint stickers', description: '3D puzzle-এর প্রতিটি sticker-এ tap/click করো। নির্বাচিত রং সেই sticker-এ বসবে। অন্য face-এর জন্য face selector বদলাও।' },
      { label: 'Reset', description: 'ভুল paint হলে Reset blank state-এ ফিরিয়ে দেয়; এরপর আবার color বসাতে পারো।' },
      { label: 'Solve actions', description: 'সব sticker পূরণ হলে Solve Myself, Step অথবা Auto-Solve বেছে নাও। অসম্পূর্ণ state থাকলে solve button disabled থাকবে।' },
      { label: 'Auto-Fill warning', description: 'Auto-Fill শুধু ফাঁকা sticker-এ palette balance করে রং বসায়; এটি physical cube-এর আসল রং scan করে না। সঠিক scrambled state তৈরির জন্য প্রতিটি রং নিজে যাচাই করো।' },
    ],
    tip: 'বাস্তব puzzle কপি করলে center ও face color convention মিলিয়ে প্রতিটি sticker যাচাই করো; Auto-Fill-কে real scan-এর বিকল্প ভেবো না।',
  },
  {
    id: 'formulas',
    shortTitle: 'Formulas',
    title: 'Learn & Demonstrate Formulas',
    subtitle: 'Menu → Formulas থেকে formula library খুলে notation শেখা এবং 3D demonstration দেখা যায়।',
    icon: Layers3,
    visual: 'formulas',
    points: [
      { label: 'Search & filter', description: 'Formula name বা notation দিয়ে search করো। Puzzle family, size এবং category filter করে প্রয়োজনীয় formula খুঁজে নাও। Library-তে 2×2–10×10 OLL/PLL এবং Megaminx-এর formula/move collection-ও আছে।' },
      { label: 'Formula card', description: 'প্রতিটি card-এ নাম, notation, description, move count, estimated move saving এবং learning/speed metrics থাকে।' },
      { label: '3D preview', description: 'Card-এর পাশে থাকা mini 3D model ঘুরিয়ে formula-র effect দেখা যায়।' },
      { label: 'Demonstrate on Puzzle', description: 'Button চাপলে formula active puzzle-এ demonstrate হবে। অন্য size/family দরকার হলে app উপযুক্ত size load করে demo চালাতে বলতে পারে।' },
      { label: 'Google Drive formulas', description: 'Formula window-এ Drive connect/import option থাকলে নিজের Drive থেকে supported formula file আনতে পারো। এটি ব্যবহার করতে internet ও Google sign-in লাগবে।' },
    ],
    tip: 'Notation একবারে মুখস্থ না করে formula preview দেখে move-by-move practice করো।',
  },
  {
    id: 'ai',
    shortTitle: 'AI & Voice',
    title: 'AI Coach & Voice Commands',
    subtitle: 'Puzzle সম্পর্কে প্রশ্ন করো অথবা supported voice input দিয়ে command পাঠাও।',
    icon: Sparkles,
    visual: 'ai',
    points: [
      { label: 'AI Coach', description: 'উপরের AI button থেকে puzzle নিয়ে প্রশ্ন, solving guidance বা supported app command লিখে পাঠাও। AI live puzzle context এবং screen snapshot-ও পেতে পারে।' },
      { label: 'Voice Command', description: 'Microphone button-এ tap/click করে কথা বলো। Browser-এর speech-recognition support ও microphone permission অনুযায়ী transcript তৈরি হয়; আবার press/stop করলে command process হয়।' },
      { label: 'Supported commands', description: 'AI তোমার request অনুযায়ী puzzle switch, scramble, formula/moves apply, solve, step, undo/reset, speed বা view change-এর মতো supported action চালাতে পারে।' },
      { label: 'Internet requirement', description: 'AI Coach ও Voice Command-এর জন্য active internet দরকার। Internet না থাকলে AI option-এ click করলে "Internet is unavailable" বার্তা দেখাবে, তবে local 3D puzzle practice, scramble ও local tools ব্যবহার করা যাবে।' },
    ],
    tip: 'AI বা Voice Command ব্যবহার করার সময় device-এর internet connection চালু রাখো।',
  },
  {
    id: 'progress',
    shortTitle: 'History & Stats',
    title: 'History, Quests & Progress',
    subtitle: 'আগের solve replay করো এবং নিজের improvement track করো।',
    icon: Trophy,
    visual: 'progress',
    points: [
      { label: 'History', description: 'Menu → History-তে scramble, solve, notation, move count এবং solve time-এর log দেখা যায়। Replay button দিয়ে আগের scramble আবার practice করতে পারো।' },
      { label: 'Quests & Stats', description: 'Daily quests, XP, day/week streak, rank badge, event-based skill tier, personal best এবং average performance metrics দেখা যায়।' },
      { label: 'Timer / TPS', description: 'প্রধান screen-এর timer solve time দেখায়। TPS হলো move count ভাগ elapsed seconds—গতি তুলনা করার একটি metric।' },
      { label: 'Solve records', description: 'Completed solve-গুলো family ও size অনুযায়ী statistics-এ জমা হয়; তাই event বদলালে সংশ্লিষ্ট stats-ও বদলাবে।' },
    ],
    tip: 'একই puzzle family ও size-এ নিয়মিত solve করলে নিজের PB এবং average trend তুলনা করা সহজ হয়।',
  },
  {
    id: 'appearance',
    shortTitle: 'Look & Tools',
    title: 'Customize the 3D Arena',
    subtitle: 'Look এবং Tools popover থেকে puzzle-এর appearance ও কিছু quick behaviour control করো।',
    icon: Settings2,
    visual: 'appearance',
    points: [
      { label: 'Cube Visual Style', description: 'Look ▾ খুলে Classic, Soft Glow, Crystal Glass, Circuit ও Smart Tech style থেকে এক বা একাধিক বেছে নাও। একাধিক style active থাকলে সেগুলো একসঙ্গে visual effect দিতে পারে।' },
      { label: 'Crystal Glass character', description: 'Crystal Glass active থাকলে glass-এর ভেতরের character নির্বাচন করতে পারো; Random button অন্য character বেছে দেয়।' },
      { label: 'Arena Background', description: 'Look ▾-এর background list থেকে Sci-Fi Galaxy, Black Hole, Nebula, Cyber Arena, Studio Daylight ইত্যাদি preset নির্বাচন করো।' },
      { label: 'Orbit Companions', description: 'Sun, Planet, Galaxy, Black Hole, Comet, Binary Star, Pulsar, Satellite ও Asteroids-এর মতো 3D object যোগ/বাদ দিতে পারো। Active companion-এর radius আলাদা slider-এ বদলানো যায়।' },
      { label: 'Smart Cube & 3D Hands', description: 'Tools ▾ থেকে Smart Cube mode চালু/বন্ধ করো। 3D Hands ON করলে manual turn-এর সময় দুই হাতের finger-trick animation দেখায়।' },
      { label: 'Speed & Camera Angle', description: 'Tools ▾-এর Speed slider animation speed বদলায়। Iso, Front, Top preset দ্রুত camera angle পাল্টায়।' },
    ],
    tip: 'Look options শুধু visual/scene appearance বদলায়; puzzle-এর actual scramble state বদলানোর জন্য Scramble বা move controls ব্যবহার করতে হয়।',
  },
  {
    id: 'settings',
    shortTitle: 'Settings & Sync',
    title: 'Settings, Devices & Backup',
    subtitle: 'Menu → Settings খুলে চারটি category-তে app-এর global preference এবং connected services নিয়ন্ত্রণ করো।',
    icon: Settings2,
    visual: 'settings',
    points: [
      { label: 'Style & Orbit', description: 'Puzzle style, Smart Cube styling, Orbit companions এবং তাদের scale/radius সম্পর্কিত setting এখানে পাওয়া যায়।' },
      { label: 'Arena & Media', description: 'UI theme এবং 3D arena background বদলাও। Custom Background Studio-তে preset, solid color, gradient, Sci-Fi grid অথবা নিজের photo/video ব্যবহার করার option আছে।' },
      { label: 'Controls & VR', description: 'Sound Effects, Vibration Haptics, preferred language, Welcome intro, manual move-এ 3D hands এবং VR stereoscopic view control করো। Supported VR browser/headset থাকলে WebXR session launch করতে পারো।' },
      { label: 'Profile & Sync', description: 'Player profile edit করো এবং Google Drive cloud backup ও restore পরিচালনা করো।' },
      { label: 'Google Drive Cloud Sync', description: 'Google sign-in করে progress backup upload/sync অথবা existing backup restore করো। Restore করলে বর্তমান local progress বদলে যেতে পারে, তাই সঠিক backup নিশ্চিত হও।' },
      { label: 'Edit Profile', description: 'Settings থেকে profile edit করে name, date of birth, country, language ও greeting preferences update করা যায়।' },
    ],
    tip: 'Cloud restore করার আগে প্রয়োজন হলে বর্তমান progress sync করে রাখো।',
  },
  {
    id: 'mobile',
    shortTitle: 'Mobile UI',
    title: 'Use KUBIK on a Phone',
    subtitle: 'ছোট screen-এ control dock তিনটি tab-এ ভাগ করা থাকে।',
    icon: Gamepad2,
    visual: 'mobile',
    points: [
      { label: 'Play tab', description: 'Scramble, Solve, Step, Undo, Reset এবং solving action এখানে থাকে।' },
      { label: 'Puzzle tab', description: 'Puzzle family/size এবং manual puzzle controls এখানে থাকে।' },
      { label: 'Arena tab', description: 'Look, visual style, background এবং scene customization options এখানে থাকে।' },
      { label: 'Hide / Show Controls', description: 'Hide চাপলে উপরের বামের status/timer, উপরের ডানের ৩-বার Menu এবং Hide-এর জায়গায় Show button ছাড়া সব hide হবে; Show চাপলেই বা H key চাপলে সব ফিরে আসবে।' },
      { label: 'Keyboard Shortcuts', description: 'Desktop-এ R/U/F/L/D/B ও M/E/S (+ Shift দিয়ে prime), Z দিয়ে Undo, Space দিয়ে Scramble, V দিয়ে camera reset এবং H দিয়ে Hide/Show করা যায়।' },
      { label: 'Top shortcuts', description: 'Menu, Camera, Color, AI ও Mic button phone screen-এর উপরের ডান দিকে থাকে।' },
    ],
    tip: 'বেশি জায়গা পেতে dock Hide করো এবং প্রয়োজনে নিচের ডান দিকের Show বা H key ব্যবহার করো; camera scan করার আগে phone স্থির রাখো।',
  },
  {
    id: 'workflow',
    shortTitle: 'Best Workflow',
    title: 'A Good First Practice Session',
    subtitle: 'এই ছোট workflow অনুসরণ করলে app-এর মূল featureগুলো নিরাপদে শিখতে পারবে।',
    icon: Lightbulb,
    visual: 'workflow',
    points: [
      { label: '1 — Start simple', description: 'Puzzle হিসেবে Cube এবং size হিসেবে 3×3 নির্বাচন করো।' },
      { label: '2 — Scramble', description: 'Medium difficulty দিয়ে Scramble চালিয়ে puzzle-এর state বদলাও।' },
      { label: '3 — Explore controls', description: 'খালি arena-তে drag করে view ঘোরাও; face-এ drag বা manual move pad দিয়ে একটি layer turn করো।' },
      { label: '4 — Learn a solve', description: 'Step ব্যবহার করে solver-এর move দেখো, অথবা Auto-Solve-এর Beginner / Medium / Advance mode চালাও।' },
      { label: '5 — Review progress', description: 'Solve শেষ হলে summary দেখো; Menu → History ও Quests & Stats থেকে record এবং improvement দেখো।' },
    ],
    tip: 'Camera scan ও AI feature ব্যবহার করার আগে তাদের permission, lighting এবং online connection ঠিক আছে কি না দেখে নাও।',
  },
];

const MiniButton: React.FC<{ children: React.ReactNode; active?: boolean; tint?: 'cyan' | 'indigo' | 'green' }> = ({
  children,
  active = false,
  tint = 'cyan',
}) => {
  const colors = {
    cyan: active ? 'border-cyan-300 bg-cyan-400 text-slate-950' : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200',
    indigo: active ? 'border-indigo-300 bg-indigo-400 text-slate-950' : 'border-indigo-500/35 bg-indigo-500/10 text-indigo-200',
    green: active ? 'border-emerald-300 bg-emerald-400 text-slate-950' : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200',
  };
  return <span className={`inline-flex items-center justify-center rounded-lg border px-2.5 py-1.5 text-[10px] sm:text-xs font-bold ${colors[tint]}`}>{children}</span>;
};

const PreviewFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-2xl border border-cyan-500/25 bg-[#070d1b] p-3 sm:p-4 shadow-inner shadow-black/30">
    {children}
  </div>
);

const StickerGrid: React.FC<{ size?: number }> = ({ size = 3 }) => {
  const stickers = ['#f8fafc', '#dc2626', '#facc15', '#16a34a', '#2563eb', '#f97316', '#16a34a', '#f8fafc', '#dc2626'];
  return (
    <div className="grid aspect-square w-28 grid-cols-3 gap-1 rounded-lg border border-slate-700 bg-slate-950 p-1.5 sm:w-32">
      {Array.from({ length: 9 }, (_, idx) => (
        <span key={`${size}-${idx}`} className="rounded-[4px] border border-black/30" style={{ backgroundColor: stickers[idx] }} />
      ))}
    </div>
  );
};

const GuidePreview: React.FC<{ type: GuideVisual }> = ({ type }) => {
  switch (type) {
    case 'dashboard':
      return (
        <PreviewFrame>
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
            <div><div className="text-[9px] uppercase tracking-[.18em] text-cyan-300">3×3 Cube · Online</div><div className="mt-1 text-lg font-bold font-mono-tabular text-white">12.48s</div><div className="text-[9px] text-slate-400">24 moves · 1.9 TPS</div></div>
            <div className="flex flex-col gap-1"><MiniButton>Menu</MiniButton><MiniButton>Camera</MiniButton><MiniButton>Color</MiniButton></div>
          </div>
          <div className="my-3 flex min-h-32 items-center justify-center rounded-xl border border-cyan-500/15 bg-[radial-gradient(circle,rgba(8,145,178,.16),transparent_68%)]">
            <div className="flex -rotate-6 items-center gap-1.5 drop-shadow-[0_14px_16px_rgba(0,0,0,.5)]"><div className="grid grid-cols-3 gap-1 rounded-md border border-slate-700 bg-slate-950 p-1"><span className="h-7 w-7 rounded-sm bg-red-500"/><span className="h-7 w-7 rounded-sm bg-white"/><span className="h-7 w-7 rounded-sm bg-green-500"/><span className="h-7 w-7 rounded-sm bg-yellow-400"/><span className="h-7 w-7 rounded-sm bg-blue-500"/><span className="h-7 w-7 rounded-sm bg-orange-500"/><span className="h-7 w-7 rounded-sm bg-white"/><span className="h-7 w-7 rounded-sm bg-red-500"/><span className="h-7 w-7 rounded-sm bg-green-500"/></div><div className="hidden h-20 w-5 -skew-y-12 rounded-r-md border border-slate-600 bg-cyan-950/70 sm:block"/></div>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5"><MiniButton tint="indigo">Scramble</MiniButton><MiniButton>Auto-Solve</MiniButton><MiniButton>Step</MiniButton><MiniButton>Undo</MiniButton><MiniButton>Reset</MiniButton></div>
          <div className="mt-2 text-center text-[9px] text-slate-500">Illustration of the main screen · actual layout adapts to device size</div>
        </PreviewFrame>
      );
    case 'puzzle':
      return <PreviewFrame><div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Puzzle selector</div><div className="mt-2 flex flex-wrap gap-1.5"><MiniButton active>Cube</MiniButton><MiniButton>Mirror</MiniButton><MiniButton>Pyraminx</MiniButton><MiniButton>Megaminx</MiniButton><MiniButton>Skewb</MiniButton><MiniButton>Axis</MiniButton></div><div className="mt-3 flex items-center gap-2"><MiniButton active>3×3</MiniButton><MiniButton>4×4</MiniButton><MiniButton>5×5</MiniButton><MiniButton>10×10</MiniButton></div><div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3"><div className="mb-2 text-[10px] text-slate-400">Manual move pad</div><div className="grid grid-cols-6 gap-1">{['U','D','L','R','F','B','U′','D′','L′','R′','F′','B′'].map((m) => <span key={m} className="rounded border border-slate-700 bg-slate-900 py-1.5 text-center font-mono-tabular text-xs text-cyan-200">{m}</span>)}</div></div></PreviewFrame>;
    case 'moves':
      return <PreviewFrame><div className="grid grid-cols-2 gap-2"><div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3"><Rotate3D className="mb-2 h-5 w-5 text-cyan-300"/><div className="text-xs font-bold text-white">View rotation</div><div className="mt-1 text-[10px] leading-relaxed text-slate-400">Drag on empty arena space</div><div className="mt-3 rounded-lg border border-slate-700 bg-slate-950 p-3 text-center text-lg text-cyan-200">↻ 360°</div></div><div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3"><Puzzle className="mb-2 h-5 w-5 text-emerald-300"/><div className="text-xs font-bold text-white">Layer turn</div><div className="mt-1 text-[10px] leading-relaxed text-slate-400">Swipe on a face sticker</div><div className="mt-3 rounded-lg border border-slate-700 bg-slate-950 p-3 text-center font-mono-tabular text-lg text-emerald-200">R ↗</div></div></div><div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/80 p-2 text-[10px] text-slate-400">In Color / Inspection mode, drag rotates the view instead of turning a piece.</div></PreviewFrame>;
    case 'solve':
      return <PreviewFrame><div className="flex flex-wrap items-center gap-1.5"><MiniButton tint="indigo" active>Light</MiniButton><MiniButton>Medium</MiniButton><MiniButton>Hard</MiniButton></div><div className="my-3 grid grid-cols-2 gap-2"><MiniButton tint="indigo">Scramble</MiniButton><MiniButton active>Auto-Solve</MiniButton><MiniButton>Step</MiniButton><MiniButton>Undo</MiniButton><MiniButton>Reset</MiniButton><MiniButton>Tools ▾</MiniButton></div><div className="rounded-xl border border-slate-800 bg-slate-950 p-3"><div className="text-[10px] uppercase tracking-wider text-cyan-300">Auto-Solve skill</div><div className="mt-2 grid grid-cols-3 gap-1.5"><div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2 text-center"><div className="text-xs font-bold text-white">Beginner</div><div className="text-[9px] text-slate-400">slower</div></div><div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-2 text-center"><div className="text-xs font-bold text-white">Medium</div><div className="text-[9px] text-slate-400">balanced</div></div><div className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-2 text-center"><div className="text-xs font-bold text-white">Advance</div><div className="text-[9px] text-slate-400">faster</div></div></div></div></PreviewFrame>;
    case 'camera':
      return <PreviewFrame><div className="grid grid-cols-[1fr_auto] items-center gap-3"><div className="rounded-xl border border-slate-700 bg-black p-3"><div className="flex items-center justify-between text-[9px] text-cyan-200"><span>CAMERA PREVIEW</span><span>LIVE</span></div><div className="my-3 flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-cyan-500/45 bg-[radial-gradient(circle,rgba(8,145,178,.18),transparent)]"><StickerGrid/></div><div className="flex justify-between text-[9px] text-slate-400"><span>Align Front face</span><span>Confirm</span></div></div><div className="space-y-1.5"><MiniButton active>F ✓</MiniButton><MiniButton>R</MiniButton><MiniButton>U</MiniButton><MiniButton>L</MiniButton><MiniButton>D</MiniButton><MiniButton>B</MiniButton></div></div><div className="mt-3 flex flex-wrap gap-1.5"><MiniButton>White Balance</MiniButton><MiniButton>Auto-Boost</MiniButton><MiniButton tint="green">Confirm Face</MiniButton></div><div className="mt-2 text-[9px] text-slate-500">Example only · scan order depends on the selected puzzle family</div></PreviewFrame>;
    case 'color':
      return <PreviewFrame><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><div className="text-[10px] uppercase tracking-wider text-slate-400">Select a face and paint stickers</div><div className="mt-2 grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-950 p-2">{['#fff','#dc2626','#facc15','#16a34a','#2563eb','#f97316','#fff','#dc2626','#16a34a'].map((c,i)=><span key={`${c}-${i}`} className="aspect-square rounded-md border border-black/40" style={{backgroundColor:c}}/>)}</div></div><div className="flex flex-col gap-1.5"><span className="mb-1 text-[9px] text-slate-400">Palette</span>{['#fff','#dc2626','#facc15','#16a34a','#2563eb','#f97316'].map((c)=><span key={c} className="h-6 w-6 rounded-full border border-white/30" style={{backgroundColor:c}}/>)}<span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-cyan-400 text-[9px] text-cyan-200">+</span></div></div><div className="mt-3 flex flex-wrap gap-1.5"><MiniButton>Auto-Fill</MiniButton><MiniButton>Reset</MiniButton><MiniButton tint="green">Solve Myself</MiniButton><MiniButton>Step</MiniButton><MiniButton active>Auto-Solve</MiniButton></div></PreviewFrame>;
    case 'formulas':
      return <PreviewFrame><div className="flex flex-wrap items-center justify-between gap-2"><div className="text-xs font-bold text-white">Formula Library</div><span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[9px] text-cyan-200">Search · Size · Category</span></div><div className="mt-3 rounded-xl border border-slate-700 bg-slate-950 p-3"><div className="text-[10px] text-slate-400">OLL · 3×3 · Example card</div><div className="mt-1 text-sm font-bold text-white">Formula preview</div><div className="my-2 rounded-lg border border-cyan-500/25 bg-cyan-500/5 p-2 font-mono-tabular text-sm text-cyan-200">R U R′ U′</div><div className="flex items-center justify-between"><span className="text-[9px] text-slate-500">3D Preview model</span><MiniButton active>Demonstrate on Puzzle</MiniButton></div></div></PreviewFrame>;
    case 'ai':
      return <PreviewFrame><div className="space-y-2"><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-200"><Sparkles className="h-4 w-4"/></span><div><div className="text-xs font-bold text-white">KUBIK AI Coach</div><div className="text-[9px] text-slate-400">Online assistant</div></div></div><div className="mr-6 rounded-xl border border-slate-700 bg-slate-900 p-2 text-[10px] text-slate-300">How can I improve my 3×3 solve?</div><div className="ml-6 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-2 text-[10px] text-cyan-100">Let's review your move sequence and suggest a more efficient approach.</div><div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 p-2"><span className="flex-1 text-[10px] text-slate-500">Type a question or command…</span><MiniButton active>Send</MiniButton></div><div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 p-2"><span className="text-[10px] text-slate-400">Voice command</span><span className="flex h-8 w-8 items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-500/10 text-cyan-200"><Mic className="h-4 w-4"/></span></div></div></PreviewFrame>;
    case 'progress':
      return <PreviewFrame><div className="grid grid-cols-3 gap-1.5"><div className="rounded-lg border border-slate-800 bg-slate-950 p-2"><Clock3 className="h-4 w-4 text-cyan-300"/><div className="mt-1 text-sm font-bold text-white">12.48s</div><div className="text-[9px] text-slate-500">Best time</div></div><div className="rounded-lg border border-slate-800 bg-slate-950 p-2"><Trophy className="h-4 w-4 text-amber-300"/><div className="mt-1 text-sm font-bold text-white">A+</div><div className="text-[9px] text-slate-500">Rank tier</div></div><div className="rounded-lg border border-slate-800 bg-slate-950 p-2"><Sparkles className="h-4 w-4 text-emerald-300"/><div className="mt-1 text-sm font-bold text-white">240 XP</div><div className="text-[9px] text-slate-500">Total XP</div></div></div><div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3"><div className="mb-2 flex justify-between text-[10px] text-slate-400"><span>Recent solve history</span><span>Replay</span></div>{['3×3 Cube · 18.42s','3×3 Cube · 16.07s','4×4 Cube · 1:12.30'].map((r,i)=><div key={r} className="flex items-center justify-between border-t border-slate-800 py-2 text-[10px]"><span className="text-slate-300">{r}</span><span className="text-cyan-300">{i===0?'Open':'Replay'}</span></div>)}</div></PreviewFrame>;
    case 'appearance':
      return <PreviewFrame><div className="grid grid-cols-2 gap-2"><div className="rounded-xl border border-slate-800 bg-slate-950 p-3"><div className="text-[10px] font-bold text-white">Look ▾</div><div className="mt-2 flex flex-wrap gap-1"><MiniButton active>Classic</MiniButton><MiniButton>Soft Glow</MiniButton><MiniButton>Crystal Glass</MiniButton><MiniButton>Circuit</MiniButton><MiniButton>Smart Tech</MiniButton></div></div><div className="rounded-xl border border-slate-800 bg-slate-950 p-3"><div className="text-[10px] font-bold text-white">Tools ▾</div><div className="mt-2 space-y-2 text-[10px] text-slate-300"><div className="flex justify-between"><span>Smart Cube</span><span className="text-cyan-300">ON / OFF</span></div><div className="flex justify-between"><span>3D Hands</span><span className="text-cyan-300">ON / OFF</span></div><div className="flex justify-between"><span>Solver speed</span><span className="text-cyan-300">1.25×</span></div><div className="flex justify-between"><span>Camera</span><span className="text-cyan-300">Iso / Front / Top</span></div></div></div></div><div className="mt-2 rounded-xl border border-slate-800 bg-slate-950 p-3"><div className="text-[10px] font-bold text-white">Settings tabs</div><div className="mt-2 flex flex-wrap gap-1.5"><MiniButton>Style & Orbit</MiniButton><MiniButton>Arena & Media</MiniButton><MiniButton>Controls & VR</MiniButton><MiniButton>Profile & Sync</MiniButton></div></div></PreviewFrame>;
    case 'settings':
      return <PreviewFrame><div className="grid grid-cols-2 gap-1.5"><MiniButton active>Style & Orbit</MiniButton><MiniButton>Arena & Media</MiniButton><MiniButton>Controls & VR</MiniButton><MiniButton>Profile & Sync</MiniButton></div><div className="mt-3 space-y-2"><div className="rounded-xl border border-slate-800 bg-slate-950 p-3"><div className="text-[10px] font-bold text-white">Controls & VR</div><div className="mt-2 space-y-1.5 text-[10px] text-slate-300"><div className="flex justify-between"><span>Sound Effects</span><span className="text-emerald-300">ON</span></div><div className="flex justify-between"><span>Vibration Haptics</span><span className="text-emerald-300">ON</span></div><div className="flex justify-between"><span>3D Hands</span><span className="text-cyan-300">OFF</span></div><div className="flex justify-between"><span>VR View</span><span className="text-cyan-300">Optional</span></div></div></div><div className="rounded-xl border border-slate-800 bg-slate-950 p-3"><div className="text-[10px] font-bold text-white">Profile & Sync</div><div className="mt-2 flex flex-wrap gap-1.5"><MiniButton>Google Drive</MiniButton><MiniButton>Profile</MiniButton></div></div></div></PreviewFrame>;
    case 'mobile':
      return <PreviewFrame><div className="mx-auto max-w-xs rounded-2xl border border-slate-700 bg-slate-950 p-3"><div className="flex items-center justify-between"><span className="text-[10px] font-bold text-white">Control Dock</span><MiniButton>Hide</MiniButton></div><div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-900 p-1"><MiniButton active>Play</MiniButton><MiniButton>Puzzle</MiniButton><MiniButton>Arena</MiniButton></div><div className="mt-3 grid grid-cols-2 gap-2"><MiniButton tint="indigo">Scramble</MiniButton><MiniButton active>Solve</MiniButton><MiniButton>Step</MiniButton><MiniButton>Undo</MiniButton></div><div className="mt-3 rounded-lg border border-slate-800 p-2 text-center text-[9px] text-slate-400">Menu · Camera · Color · AI · Mic shortcuts stay at the top</div></div></PreviewFrame>;
    case 'workflow':
      return <PreviewFrame><div className="space-y-2">{[{n:'01',t:'Choose 3×3 Cube',d:'Pick a family and size'},{n:'02',t:'Press Scramble',d:'Create a new practice state'},{n:'03',t:'Try a manual turn',d:'Use the move pad or swipe a face'},{n:'04',t:'Press Step / Auto-Solve',d:'Learn the solver sequence'},{n:'05',t:'Review History & Stats',d:'Check time, moves and progress'}].map((s)=><div key={s.n} className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 p-2.5"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/10 font-mono-tabular text-xs font-bold text-cyan-200">{s.n}</span><div><div className="text-xs font-bold text-white">{s.t}</div><div className="text-[10px] text-slate-400">{s.d}</div></div><CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-emerald-300"/></div>)}</div></PreviewFrame>;
  }
};

interface AppGuideModalProps {
  onClose: () => void;
}

export const AppGuideModal: React.FC<AppGuideModalProps> = ({ onClose }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const chapter = CHAPTERS[activeIndex];
  const ChapterIcon = chapter.icon;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') setActiveIndex((v) => Math.min(CHAPTERS.length - 1, v + 1));
      if (event.key === 'ArrowLeft') setActiveIndex((v) => Math.max(0, v - 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const goTo = (index: number) => setActiveIndex(Math.max(0, Math.min(CHAPTERS.length - 1, index)));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kubik-guide-title"
      data-testid="kubik-app-guide"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/90 p-2 sm:p-4 backdrop-blur-sm"
    >
      <div className="flex h-[min(900px,96dvh)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-cyan-400/35 bg-[#080e1d] shadow-[0_24px_100px_rgba(0,0,0,.7)]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-cyan-500/20 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-cyan-200"><BookOpen className="h-5 w-5"/></span>
            <div className="min-w-0">
              <div className="text-[9px] font-mono-tabular uppercase tracking-[.22em] text-cyan-300">KUBIK // USER GUIDE</div>
              <h1 id="kubik-guide-title" className="truncate text-base font-bold text-white sm:text-lg">Interactive App Tour</h1>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close guide" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400 hover:text-white"><X className="h-4 w-4"/></button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="shrink-0 border-b border-slate-800 bg-slate-950/50 p-2 md:w-60 md:border-b-0 md:border-r md:p-3">
            <div className="mb-2 hidden px-2 text-[9px] font-bold uppercase tracking-[.18em] text-slate-500 md:block">Guide chapters · {CHAPTERS.length}</div>
            <nav aria-label="Guide chapters" className="flex gap-1.5 overflow-x-auto pb-1 kubik-scroll md:block md:space-y-1 md:overflow-y-auto md:pb-0">
              {CHAPTERS.map((item, index) => {
                const Icon = item.icon;
                const active = index === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goTo(index)}
                    aria-current={active ? 'step' : undefined}
                    className={`flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors md:w-full ${active ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100' : 'border-transparent bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'}`}
                  >
                    <Icon className="h-4 w-4 shrink-0"/>
                    <span className="whitespace-nowrap text-[10px] font-semibold sm:text-[11px] md:whitespace-normal">{String(index + 1).padStart(2, '0')}. {item.shortTitle}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <main className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 kubik-scroll">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                  <ChapterIcon className="h-3.5 w-3.5"/>{chapter.shortTitle}
                </div>
                <span className="font-mono-tabular text-[10px] text-slate-500">CHAPTER {activeIndex + 1} / {CHAPTERS.length}</span>
              </div>
              <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{chapter.title}</h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-400 sm:text-sm">{chapter.subtitle}</p>

              <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(260px,.9fr)_minmax(0,1.1fr)] lg:items-start">
                <GuidePreview type={chapter.visual}/>
                <div className="space-y-2.5">
                  {chapter.points.map((point, index) => (
                    <section key={`${chapter.id}-${point.label}`} className="rounded-xl border border-slate-800 bg-slate-900/55 p-3 sm:p-3.5">
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-cyan-500/25 bg-cyan-500/10 font-mono-tabular text-[10px] font-bold text-cyan-200">{index + 1}</span>
                        <div className="min-w-0"><h3 className="text-xs font-bold text-slate-100 sm:text-sm">{point.label}</h3><p className="mt-1 text-[11px] leading-relaxed text-slate-400 sm:text-xs">{point.description}</p></div>
                      </div>
                    </section>
                  ))}
                </div>
              </div>

              {chapter.tip && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"/>
                  <div><div className="text-[10px] font-bold uppercase tracking-wider text-amber-200">Helpful tip</div><p className="mt-1 text-[11px] leading-relaxed text-slate-300 sm:text-xs">{chapter.tip}</p></div>
                </div>
              )}
            </div>

            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/70 px-3 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-[10px] text-slate-500">{activeIndex + 1} of {CHAPTERS.length}</span>
                <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-slate-800 sm:block"><div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${((activeIndex + 1) / CHAPTERS.length) * 100}%` }}/></div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="mr-1 rounded-lg px-3 py-2 text-[11px] font-semibold text-slate-400 hover:text-white">Skip tour</button>
                <button type="button" disabled={activeIndex === 0} onClick={() => goTo(activeIndex - 1)} className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 disabled:cursor-not-allowed disabled:opacity-35"><ArrowLeft className="h-3.5 w-3.5"/>Back</button>
                {activeIndex < CHAPTERS.length - 1 ? (
                  <button type="button" onClick={() => goTo(activeIndex + 1)} className="inline-flex h-9 items-center gap-1 rounded-lg bg-cyan-400 px-3.5 text-xs font-bold text-slate-950 hover:bg-cyan-300">Next<ArrowRight className="h-3.5 w-3.5"/></button>
                ) : (
                  <button type="button" onClick={onClose} className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-400 px-3.5 text-xs font-bold text-slate-950 hover:bg-emerald-300"><CheckCircle2 className="h-3.5 w-3.5"/>Finish guide</button>
                )}
              </div>
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
};
