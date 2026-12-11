import { modelTranslucency } from "../three/glb";
import { ROOMS } from "../data/rooms";
import { openingPlace, polygonArea, wallSeg } from "../lib/room";
import { useUI } from "../store/ui";
import { GROUNDS, SCENERY, WEATHER, skyState } from "../lib/sky";
import {
  useScene,
  CYC_COLORS,
  type StudioWindow,
  lightLabel,
  panelLabel,
  propLabel,
  modelChestPoint,
  modelFacePoint,
  type ModelItem,
  type Vec3,
  type BackWallId,
} from "../store/scene";
import {
  ASPECTS,
  BODY_PRESETS,
  ISOS,
  LENSES,
  LENS_GROUPS,
  SENSORS,
  SHUTTERS,
  WB_PRESETS,
  formatAperture,
  formatShutter,
  getBody,
  lensApertures,
  lensMaxAperture,
  lensMountsFor,
} from "../data/camera";
import {
  depthOfField,
  equivFocal,
  ev100,
  exposureScale,
  horizontalFov,
  luxForExposure,
  verticalFov,
} from "../lib/optics";
import { LightInspector } from "./LightInspector";
import {
  POSES,
  REST,
  JOINT_NAMES,
  getPose,
  type Euler3,
  type JointId,
} from "../data/poses";
import { getProp } from "../data/props";
import { useGlbMorphs } from "../three/glb";
import { PropInspector } from "./PropInspector";
import { PanelInspector } from "./PanelInspector";
import {
  Field,
  Icon,
  SectionHead,
  Segmented,
  Select,
  Slider,
  StepSlider,
  Swatches,
} from "./controls";

const WALL_COLORS = [
  { hex: "#3a3a3a", name: "Темно-сірий" },
  { hex: "#111111", name: "Чорний" },
  { hex: "#e8e6e1", name: "Білий" },
  { hex: "#6b5a4a", name: "Теплий" },
];

/** Полярні координати приладу/камери відносно цілі: відстань по підлозі та азимут. */
function polar(pos: Vec3, target: Vec3) {
  const dx = pos[0] - target[0];
  const dz = pos[2] - target[2];
  return {
    dist: Math.hypot(dx, dz),
    az: ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360,
  };
}
function fromPolar(target: Vec3, dist: number, azDeg: number, y: number): Vec3 {
  const a = (azDeg * Math.PI) / 180;
  return [target[0] + Math.sin(a) * dist, y, target[2] + Math.cos(a) * dist];
}

/** Швидкий вибір часу: працює з будь-якою погодою. */
const SUN_TIMES: [string, number][] = [
  ["Ранкова золота", 5.75],
  ["Ранок", 8],
  ["Полудень", 13],
  ["Вечірня золота", 20.25],
  ["Захід", 20.85],
  ["Синя година", 21.25],
];

const BACK_WALLS: [BackWallId, string][] = [
  ["paint", "Фарба"],
  ["metal", "Метал"],
  ["mesh", "Сітки"],
  ["brick", "Цегла"],
  ["curtain", "Завіса"],
];
const BRICK_COLORS = [
  { hex: "#ece8e0", name: "Біла" },
  { hex: "#c9c4bb", name: "Сіра" },
  { hex: "#9b5038", name: "Червона" },
  { hex: "#6e3b2c", name: "Темна" },
  { hex: "#2a2a2a", name: "Чорна" },
];
const CURTAIN_COLORS = [
  { hex: "#5b1420", name: "Бордо" },
  { hex: "#1d2a4a", name: "Темно-синя" },
  { hex: "#16331f", name: "Смарагдова" },
  { hex: "#111111", name: "Чорна" },
  { hex: "#d9cfc0", name: "Кремова" },
  { hex: "#b88a2e", name: "Гірчична" },
];

function OutdoorSections() {
  const st = useScene((s) => s.studio);
  const up = useScene((s) => s.updateStudio);
  const sky = skyState(st);
  const t = st.sunTime ?? 18;
  const hh = Math.floor(t);
  const mm = Math.round((t - hh) * 60);
  const fmtLux = (v: number) =>
    v >= 10000 ? `${Math.round(v / 1000)} тис. лк` : `${Math.round(v)} лк`;
  const az = st.sunAz ?? 120;
  const azName =
    az < 30 || az > 330
      ? "за камерою — фронтальне"
      : az < 150
        ? "праворуч — бокове"
        : az <= 210
          ? "за моделлю — контрове"
          : "ліворуч — бокове";
  return (
    <>
      <div className="section">
        <SectionHead fr="FR.01" title="Сонце" />
        <div className="rows">
          <div className="sun-times">
            {SUN_TIMES.map(([name, h]) => (
              <button
                key={name}
                className={"btn" + (Math.abs(t - h) < 0.1 ? " active" : "")}
                onClick={() => up({ sunTime: h, roomId: undefined })}
              >
                {name}
              </button>
            ))}
          </div>
          <Slider
            label="Час доби"
            value={t}
            min={5}
            max={21.5}
            step={0.05}
            format={() =>
              `${hh}:${String(mm).padStart(2, "0")} · ${sky.elev > 0 ? `сонце ${Math.round(sky.elev)}°` : "за обрієм"}`
            }
            onChange={(v) => up({ sunTime: v, roomId: undefined })}
          />
          <Slider
            label="Звідки світить"
            value={az}
            min={0}
            max={360}
            step={1}
            digits={0}
            unit="°"
            accent
            onChange={(v) => up({ sunAz: v, roomId: undefined })}
          />
          <p className="note">
            {azName}. Схід ~5:00, захід ~21:00. Золота година — коли сонце нижче
            10°: тепле, довгі тіні.
          </p>
          <div className="readout">
            <div>
              <div className="label">Пряме сонце</div>
              <div className="v">
                {sky.sunLux > 1 ? fmtLux(sky.sunLux) : "—"}
              </div>
            </div>
            <div>
              <div className="label">Небо</div>
              <div className="v">{fmtLux(sky.skyLux)}</div>
            </div>
            <div>
              <div className="label">Колір сонця</div>
              <div className="v">
                {sky.sunLux > 1 ? `${Math.round(sky.sunK / 100) * 100} K` : "—"}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="section">
        <SectionHead fr="FR.02" title="Погода" />
        <div className="rows">
          <div
            className="weather-grid"
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}
          >
            {WEATHER.map((w) => (
              <button
                key={w.id}
                className={
                  "btn" + ((st.weather ?? "clear") === w.id ? " active" : "")
                }
                style={{
                  height: "auto",
                  padding: "6px 8px",
                  textAlign: "left",
                  flexDirection: "column",
                  alignItems: "flex-start",
                }}
                title={w.meta}
                onClick={() =>
                  up({
                    weather: w.id,
                    ground:
                      w.id === "snow"
                        ? "snow"
                        : st.ground === "snow"
                          ? "grass"
                          : st.ground,
                    roomId: undefined,
                  })
                }
              >
                {w.name}
              </button>
            ))}
          </div>
          <p className="note">{sky.weather.meta}.</p>
          <Slider
            label="Серпанок / дим"
            value={st.haze * 100}
            min={0}
            max={100}
            step={1}
            digits={0}
            unit="%"
            onChange={(v) => up({ haze: v / 100 })}
          />
        </div>
      </div>
      <div className="section">
        <SectionHead fr="FR.03" title="Місце" />
        <div className="rows">
          <Field label="Земля">
            <Select
              value={st.ground ?? "grass"}
              onChange={(v) => up({ ground: v, roomId: undefined })}
              options={GROUNDS.map((g) => ({
                id: g.id,
                label: `${g.name} · відбиває ${Math.round(g.albedo * 100)}%`,
              }))}
            />
          </Field>
          <Field label="Обстановка">
            <Select
              value={st.scenery ?? "park"}
              onChange={(v) => up({ scenery: v, roomId: undefined })}
              options={SCENERY.map((g) => ({ id: g.id, label: g.name }))}
            />
          </Field>
          <p className="note">
            Світла земля (пісок, сніг, бетон) працює як великий відбивач знизу,
            трава й асфальт майже не підсвічують.
          </p>
        </div>
      </div>
    </>
  );
}

function StudioInspector() {
  const st = useScene((s) => s.studio);
  const up = useScene((s) => s.updateStudio);
  const applyRoom = useScene((s) => s.applyRoom);
  const cycOn = st.cyc !== false;
  const wins = st.windows ?? [];
  const span = (w: StudioWindow) =>
    Math.max(0.2, openingPlace(st, w).len - w.width - 0.2);
  const hasPlan = (st.plan?.length ?? 0) >= 3;
  const wallOptions = hasPlan
    ? st.plan!.map((_, i) => ({
        id: String(i),
        label: `Стіна ${i + 1} · ${wallSeg(st.plan!, i).len.toFixed(1)} м`,
      }))
    : [
        { id: "left", label: "Ліва стіна" },
        { id: "right", label: "Права стіна" },
        { id: "back", label: "Задня стіна" },
        { id: "front", label: "Передня стіна" },
      ];
  const setWin = (i: number, p: Partial<StudioWindow>) =>
    up({
      windows: wins.map((w, j) => (j === i ? { ...w, ...p } : w)),
      roomId: undefined,
    });
  const locSwitch = (
    <div className="section">
      <SectionHead fr="FR.00" title="Локація" />
      <div className="rows">
        <Segmented
          full
          value={st.outdoor ? "out" : "in"}
          onChange={(v) =>
            up(
              v === "out"
                ? {
                    outdoor: true,
                    sunTime: st.sunTime ?? 18,
                    sunAz: st.sunAz ?? 120,
                    weather: st.weather ?? "clear",
                    ground: st.ground ?? "grass",
                    scenery: st.scenery ?? "park",
                    roomId: undefined,
                  }
                : { outdoor: false, roomId: undefined },
            )
          }
          options={[
            { id: "in", label: "Студія / кімната" },
            { id: "out", label: "Надворі" },
          ]}
        />
        <Field label="Готова локація">
          <Select
            value={
              ROOMS.find(
                (r) => r.id === st.roomId && !!r.outdoor === !!st.outdoor,
              )?.id ?? ""
            }
            onChange={(v) => v && applyRoom(v)}
            options={[
              { id: "", label: "— власне налаштування —" },
              ...ROOMS.filter((r) => !!r.outdoor === !!st.outdoor).map((r) => ({
                id: r.id,
                label: r.name,
              })),
            ]}
          />
        </Field>
        <p className="note">
          {ROOMS.find((r) => r.id === st.roomId)?.meta ??
            (st.outdoor
              ? "Сонце, небо й погода — з освітленістю в люксах, як на справжньому знімальному майданчику."
              : "Оберіть кімнату — студію, лофт з вікнами чи квартиру. Далі все можна підлаштувати нижче.")}
        </p>
      </div>
    </div>
  );
  if (st.outdoor)
    return (
      <>
        {locSwitch}
        <OutdoorSections />
      </>
    );
  return (
    <>
      {locSwitch}
      <div className="section">
        <SectionHead fr="FR.01" title="Циклорама" />
        <div className="rows">
          <Segmented
            full
            value={cycOn ? "on" : "off"}
            onChange={(v) =>
              up(
                v === "on"
                  ? {
                      cyc: true,
                      roomWidth: Math.max(st.roomWidth, st.cycWidth + 1),
                      roomDepth: Math.max(st.roomDepth, st.cycDepth + 2),
                      roomHeight: Math.max(st.roomHeight, st.cycHeight + 0.3),
                    }
                  : { cyc: false },
              )
            }
            options={[
              { id: "on", label: "Є циклорама" },
              { id: "off", label: "Без циклорами" },
            ]}
          />
          {cycOn && (
            <>
              <Segmented
                full
                value={st.cycShape}
                onChange={(v) => up({ cycShape: v })}
                options={[
                  { id: "L", label: "L-подібна" },
                  { id: "U", label: "U-подібна" },
                ]}
              />
              <div className="row2">
                <Slider
                  label="Ширина"
                  value={st.cycWidth}
                  min={3}
                  max={14}
                  step={0.1}
                  digits={1}
                  unit="м"
                  onChange={(v) => up({ cycWidth: v })}
                />
                <Slider
                  label="Глибина"
                  value={st.cycDepth}
                  min={3}
                  max={12}
                  step={0.1}
                  digits={1}
                  unit="м"
                  onChange={(v) => up({ cycDepth: v })}
                />
              </div>
              <div className="row2">
                <Slider
                  label="Висота"
                  value={st.cycHeight}
                  min={2.5}
                  max={6}
                  step={0.1}
                  digits={1}
                  unit="м"
                  onChange={(v) => up({ cycHeight: v })}
                />
                <Slider
                  label="Радіус коуша"
                  value={st.cycRadius}
                  min={0.3}
                  max={1.8}
                  step={0.05}
                  digits={2}
                  unit="м"
                  accent
                  onChange={(v) => up({ cycRadius: v })}
                />
              </div>
              <Field label="Колір">
                <Swatches
                  value={st.cycColor}
                  options={CYC_COLORS}
                  onChange={(hex) => up({ cycColor: hex })}
                />
              </Field>
            </>
          )}
          <Field label="Підлога">
            <Select
              value={st.floor}
              onChange={(v) => up({ floor: v })}
              options={[
                { id: "cyclo", label: "Біла цикло (безшовна)" },
                { id: "concrete", label: "Бетон" },
                { id: "wood", label: "Дерево" },
                { id: "gloss", label: "Глянцевий чорний (відбиття)" },
              ]}
            />
          </Field>
        </div>
      </div>
      <div className="section">
        <SectionHead fr="FR.02" title="Приміщення" />
        <div className="rows">
          {hasPlan ? (
            <>
              <p className="note">
                Кімната за планом: {st.plan!.length} стін,{" "}
                {Math.abs(polygonArea(st.plan!)).toFixed(1)} м², габарити{" "}
                {st.roomWidth.toFixed(1)} × {st.roomDepth.toFixed(1)} м.
              </p>
              <div className="row2">
                <button
                  className="btn"
                  onClick={() => useUI.getState().setPlanOpen(true)}
                >
                  Редагувати план…
                </button>
                <button
                  className="btn ghost"
                  onClick={() =>
                    up({ plan: undefined, windows: [], roomId: undefined })
                  }
                >
                  Прямокутна кімната
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="row2">
                <Slider
                  label="Ширина"
                  value={st.roomWidth}
                  min={cycOn ? 8 : 3}
                  max={30}
                  step={0.1}
                  digits={1}
                  unit="м"
                  onChange={(v) =>
                    up({
                      roomWidth: cycOn ? Math.max(v, st.cycWidth + 1) : v,
                      roomId: undefined,
                    })
                  }
                />
                <Slider
                  label="Глибина"
                  value={st.roomDepth}
                  min={cycOn ? 8 : 3}
                  max={30}
                  step={0.1}
                  digits={1}
                  unit="м"
                  onChange={(v) =>
                    up({
                      roomDepth: cycOn ? Math.max(v, st.cycDepth + 2) : v,
                      roomId: undefined,
                    })
                  }
                />
              </div>
              <button
                className="btn"
                onClick={() => useUI.getState().setPlanOpen(true)}
              >
                Намалювати кімнату довільної форми…
              </button>
            </>
          )}
          <Slider
            label="Висота стелі"
            value={st.roomHeight}
            min={cycOn ? 3 : 2.3}
            max={10}
            step={0.1}
            digits={1}
            unit="м"
            onChange={(v) =>
              up({
                roomHeight: cycOn ? Math.max(v, st.cycHeight + 0.3) : v,
                roomId: undefined,
              })
            }
          />
          <Field label="Колір стін">
            <Swatches
              value={st.wallColor}
              options={WALL_COLORS}
              onChange={(hex) => up({ wallColor: hex })}
            />
          </Field>
          {!cycOn && !(st.plan && st.plan.length >= 3) && (
            <Field label="Задня стіна">
              <div className="sun-times">
                {BACK_WALLS.map(([id, name]) => (
                  <button
                    key={id}
                    className={"btn" + ((st.backWall ?? "paint") === id ? " active" : "")}
                    onClick={() => up({ backWall: id, roomId: undefined })}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </Field>
          )}
          {!cycOn && (st.backWall === "brick" || st.backWall === "curtain") && (
            <Field label={st.backWall === "brick" ? "Колір цегли" : "Колір завіси"}>
              <Swatches
                value={st.backWallColor ?? (st.backWall === "brick" ? "#ece8e0" : "#5b1420")}
                options={st.backWall === "brick" ? BRICK_COLORS : CURTAIN_COLORS}
                onChange={(hex) => up({ backWallColor: hex, roomId: undefined })}
              />
            </Field>
          )}
          <Field label="Колір стелі">
            <Swatches
              value={st.ceilingColor}
              options={WALL_COLORS}
              onChange={(hex) => up({ ceilingColor: hex })}
            />
          </Field>
          <Slider
            label="Навколишнє світло"
            value={Math.log10(st.ambientLux + 1)}
            min={0}
            max={3.4}
            step={0.01}
            format={() => `${Math.round(st.ambientLux)} лк`}
            onChange={(v) =>
              up({ ambientLux: Math.round(Math.pow(10, v) - 1) })
            }
          />
          <p className="note">
            0 лк — темна студія, ~100 лк — робоче світло, ~2000 лк — «вікно
            вдень». Колір стін і стелі тонує відбите світло.
          </p>
        </div>
      </div>
      <div className="section">
        <SectionHead fr="FR.03" title="Вікна й денне світло" />
        <div className="rows">
          {wins.map((w, i) => (
            <div
              key={i}
              className="rows"
              style={{
                borderTop: i ? "1px solid var(--line)" : undefined,
                paddingTop: i ? 8 : 0,
              }}
            >
              <Field
                label={`${w.kind === "door" ? "Двері" : "Вікно"} ${i + 1}`}
              >
                <div style={{ display: "flex", gap: 6 }}>
                  <Select
                    value={String(w.wall)}
                    onChange={(v) =>
                      setWin(i, {
                        wall: /^\d+$/.test(v)
                          ? Number(v)
                          : (v as StudioWindow["wall"]),
                        pos: 0,
                      })
                    }
                    options={wallOptions}
                  />
                  <button
                    className="btn ghost"
                    title="Прибрати"
                    onClick={() =>
                      up({
                        windows: wins.filter((_, j) => j !== i),
                        roomId: undefined,
                      })
                    }
                  >
                    ×
                  </button>
                </div>
              </Field>
              <Slider
                label="Положення вздовж стіни"
                value={w.pos}
                min={-span(w) / 2}
                max={span(w) / 2}
                step={0.05}
                digits={2}
                unit="м"
                onChange={(v) => setWin(i, { pos: v })}
              />
              <div className="row2">
                <Slider
                  label="Ширина"
                  value={w.width}
                  min={0.4}
                  max={4}
                  step={0.05}
                  digits={2}
                  unit="м"
                  onChange={(v) => setWin(i, { width: v })}
                />
                <Slider
                  label="Висота"
                  value={w.height}
                  min={0.4}
                  max={Math.max(0.5, st.roomHeight - w.sill - 0.05)}
                  step={0.05}
                  digits={2}
                  unit="м"
                  onChange={(v) => setWin(i, { height: v })}
                />
              </div>
              {w.kind !== "door" && (
                <Slider
                  label="Підвіконня"
                  value={w.sill}
                  min={0}
                  max={Math.max(0.1, st.roomHeight - w.height - 0.05)}
                  step={0.05}
                  digits={2}
                  unit="м"
                  onChange={(v) => setWin(i, { sill: v })}
                />
              )}
              {w.kind !== "door" && (
                <Slider
                  label="Блекаут-штора"
                  value={w.blackout ?? 0}
                  min={0}
                  max={1}
                  step={0.01}
                  format={(v) =>
                    v < 0.01 ? "відкрита" : v > 0.99 ? "закрита" : `${Math.round(v * 100)}%`
                  }
                  onChange={(v) =>
                    up({ windows: wins.map((x, j) => (j === i ? { ...x, blackout: v } : x)) })
                  }
                />
              )}
            </div>
          ))}
          {wins.some((w) => w.kind !== "door") && (
            <div style={{ display: "flex", gap: 6 }}>
              <button
                className="btn"
                onClick={() =>
                  up({ windows: wins.map((w) => (w.kind === "door" ? w : { ...w, blackout: 1 })) })
                }
              >
                Закрити всі блекаутом
              </button>
              <button
                className="btn ghost"
                onClick={() =>
                  up({ windows: wins.map((w) => (w.kind === "door" ? w : { ...w, blackout: 0 })) })
                }
              >
                Відкрити
              </button>
            </div>
          )}
          <button
            className="btn ghost"
            onClick={() =>
              up({
                cyc: wins.length ? st.cyc : false,
                windows: [
                  ...wins,
                  {
                    wall: hasPlan ? 0 : "left",
                    pos: 0,
                    width: 1.4,
                    height: Math.min(2, st.roomHeight - 1),
                    sill: 0.8,
                  },
                ],
                daylight: st.daylight ?? 2500,
                daylightK: st.daylightK ?? 6000,
                roomId: undefined,
              })
            }
          >
            + Додати вікно
          </button>
          <button
            className="btn ghost"
            onClick={() =>
              up({
                windows: [
                  ...wins,
                  {
                    kind: "door",
                    wall: hasPlan ? 0 : "front",
                    pos: 0,
                    width: 0.9,
                    height: Math.min(2.1, st.roomHeight - 0.1),
                    sill: 0,
                  },
                ],
                roomId: undefined,
              })
            }
          >
            + Додати двері
          </button>
          <button
            className="btn"
            onClick={() => useUI.getState().setPlanOpen(true)}
          >
            Редактор плану кімнати…
          </button>
          {wins.length > 0 && (
            <>
              <Slider
                label="Яскравість неба"
                value={Math.log10(st.daylight ?? 2500)}
                min={2}
                max={4.3}
                step={0.01}
                format={() => `${Math.round(st.daylight ?? 2500)} кд/м²`}
                onChange={(v) => up({ daylight: Math.round(Math.pow(10, v)) })}
              />
              <Slider
                label="Колір денного світла"
                value={st.daylightK ?? 6000}
                min={3500}
                max={10000}
                step={100}
                digits={0}
                unit="K"
                onChange={(v) => up({ daylightK: v })}
              />
              <p className="note">
                Вікно світить як велика м'яка панель. ~1000 кд/м² — похмуро,
                ~3000 — світлий день, 10 000+ — сонячне небо. 5500–6500 K —
                день, 8000+ K — тінь, синє небо.
              </p>
            </>
          )}
          {wins.length > 0 && cycOn && (
            <p className="note">
              Циклорама може затуляти вікна — для лофту чи квартири вимкніть її
              вище.
            </p>
          )}
        </div>
      </div>
      <div className="section">
        <SectionHead fr="FR.04" title="Атмосфера" />
        <div className="rows">
          <Slider
            label="Дим / haze"
            value={st.haze * 100}
            min={0}
            max={100}
            step={1}
            digits={0}
            unit="%"
            accent
            onChange={(v) => up({ haze: v / 100 })}
          />
          <p className="note">
            Haze робить видимими промені спотів, гобо й тіні в повітрі та трохи
            «піднімає» тіні в кадрі. Найкраще видно з контровим світлом проти
            камери.
          </p>
        </div>
      </div>
    </>
  );
}

function CameraInspector() {
  const c = useScene((s) => s.camera);
  const up = useScene((s) => s.updateCamera);
  const model = useScene((s) => s.models[0]);
  const body = getBody(c.bodyId);
  const lens = LENSES.find((l) => l.id === c.lensId) ?? LENSES[0];
  const mounts = lensMountsFor(c.sensorId);
  const apertures = lensApertures(lens, c.focal);
  /** обʼєктив і фокусна → підігнати діафрагму в межі обʼєктива */
  const fitAperture = (l: typeof lens, focal: number) => {
    const a = lensApertures(l, focal);
    return a.reduce(
      (best, v) =>
        Math.abs(Math.log(v / c.aperture)) <
        Math.abs(Math.log(best / c.aperture))
          ? v
          : best,
      a[0],
    );
  };
  const pickLens = (l: typeof lens) => {
    const focal = Math.min(l.max, Math.max(l.min, c.focal));
    up({ lensId: l.id, focal, aperture: fitAperture(l, focal) });
  };
  const dist = Math.hypot(
    c.position[0] - c.target[0],
    c.position[1] - c.target[1],
    c.position[2] - c.target[2],
  );
  const dof = depthOfField(c.sensorId, c.focal, c.aperture, dist);
  const p = polar(c.position, c.target);
  const fmtM = (v: number) => (Number.isFinite(v) ? `${v.toFixed(2)} м` : "∞");

  return (
    <>
      <div className="section">
        <SectionHead fr="FR.01" title="Камера і обʼєктив" />
        <div className="rows">
          <Field label="Пресет камери">
            <Select
              value={body.id}
              options={BODY_PRESETS.map((b) => ({ id: b.id, label: b.name }))}
              onChange={(id) => {
                const b = getBody(id);
                const keep = lensMountsFor(b.sensorId).includes(lens.mount);
                const l = keep ? lens : LENSES.find((x) => x.id === b.lensId)!;
                const focal = Math.min(l.max, Math.max(l.min, c.focal));
                up({
                  bodyId: id,
                  sensorId: b.sensorId,
                  ...(keep
                    ? {}
                    : {
                        lensId: l.id,
                        focal: l.min === l.max ? l.min : focal,
                        aperture: fitAperture(l, focal),
                      }),
                });
              }}
            />
          </Field>
          <Field label="Сенсор">
            <Select
              value={c.sensorId}
              options={SENSORS.map((s) => ({ id: s.id, label: s.name }))}
              onChange={(sensorId) => up({ sensorId })}
            />
          </Field>
          <Field label="Обʼєктив">
            <select
              className="select"
              value={c.lensId}
              onChange={(e) =>
                pickLens(LENSES.find((x) => x.id === e.target.value)!)
              }
            >
              {LENS_GROUPS.filter(
                (g) => mounts.includes(g.mount) || g.mount === lens.mount,
              ).map((g) => (
                <optgroup key={g.mount} label={g.label}>
                  {LENSES.filter((l) => l.mount === g.mount).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          {lens.max > lens.min && (
            <Slider
              label="Фокусна (зум)"
              value={c.focal}
              min={lens.min}
              max={lens.max}
              step={1}
              digits={0}
              unit="мм"
              accent
              onChange={(focal) =>
                up({
                  focal,
                  ...(c.aperture < lensMaxAperture(lens, focal) - 1e-6
                    ? { aperture: lensMaxAperture(lens, focal) }
                    : {}),
                })
              }
            />
          )}
          <div className="readout">
            <div>
              <div className="label">Кут огляду</div>
              <div className="v">
                {horizontalFov(c.sensorId, c.aspect, c.focal).toFixed(1)}° ×{" "}
                {verticalFov(c.sensorId, c.aspect, c.focal).toFixed(1)}°
              </div>
            </div>
            <div>
              <div className="label">Екв. FF</div>
              <div className="v">
                {Math.round(equivFocal(c.sensorId, c.focal))} мм
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.02" title="Експозиція" />
        <div className="rows">
          <StepSlider
            label="Діафрагма"
            values={apertures}
            value={c.aperture}
            format={formatAperture}
            accent
            onChange={(aperture) => up({ aperture })}
          />
          <StepSlider
            label="Витримка"
            values={SHUTTERS}
            value={c.shutter}
            format={formatShutter}
            onChange={(shutter) => up({ shutter })}
          />
          <StepSlider
            label="ISO"
            values={ISOS}
            value={c.iso}
            format={(v) => String(v)}
            onChange={(iso) => up({ iso })}
          />
          <Slider
            label="Баланс білого"
            value={c.wbK}
            min={2500}
            max={10000}
            step={50}
            digits={0}
            unit="K"
            onChange={(wbK) => up({ wbK })}
          />
          <div className="swatches">
            {WB_PRESETS.map((w) => (
              <button
                key={w.id}
                className={"lib-tab" + (c.wbK === w.k ? " active" : "")}
                onClick={() => up({ wbK: w.k })}
                title={`${w.k} K`}
              >
                {w.name}
              </button>
            ))}
          </div>
          <div className="readout">
            <div>
              <div className="label">EV100</div>
              <div className="v">
                {ev100(c.aperture, c.shutter, c.iso).toFixed(1)}
              </div>
            </div>
            <div>
              <div className="label">Норма при</div>
              <div className="v">
                {Math.round(luxForExposure(c.aperture, c.shutter, c.iso))} лк
              </div>
            </div>
          </div>
          <p className="note">
            Експозиція фізична: сіра карта 18% під{" "}
            {Math.round(luxForExposure(c.aperture, c.shutter, c.iso))} лк дає
            середній тон. Коефіцієнт k ={" "}
            {exposureScale(c.aperture, c.shutter, c.iso).toExponential(2)}.
          </p>
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.03" title="Кадр і позиція" />
        <div className="rows">
          <Field label="Співвідношення сторін">
            <Segmented
              small
              full
              value={c.aspect}
              options={ASPECTS.map((a) => ({ id: a.id, label: a.id }))}
              onChange={(aspect) => up({ aspect })}
            />
          </Field>
          <Slider
            label="Відстань до моделі"
            value={p.dist}
            min={0.6}
            max={10}
            step={0.05}
            unit="м"
            accent
            onChange={(d) =>
              up({ position: fromPolar(c.target, d, p.az, c.position[1]) })
            }
          />
          <Slider
            label="Кут навколо моделі"
            value={p.az > 180 ? p.az - 360 : p.az}
            min={-180}
            max={180}
            step={1}
            digits={0}
            unit="°"
            onChange={(a) =>
              up({ position: fromPolar(c.target, p.dist, a, c.position[1]) })
            }
          />
          <div className="row2">
            <Slider
              label="Висота камери"
              value={c.position[1]}
              min={0.3}
              max={3.2}
              step={0.01}
              unit="м"
              onChange={(y) =>
                up({ position: [c.position[0], y, c.position[2]] })
              }
            />
            <Slider
              label="Висота цілі"
              value={c.target[1]}
              min={0}
              max={2.4}
              step={0.01}
              unit="м"
              onChange={(y) => up({ target: [c.target[0], y, c.target[2]] })}
            />
          </div>
          <div className="row2">
            <button
              className="btn"
              onClick={() => up({ target: modelChestPoint(model) })}
            >
              Навести на торс
            </button>
            <button
              className="btn"
              onClick={() => up({ target: modelFacePoint(model) })}
            >
              Навести на очі
            </button>
          </div>
          <div className="readout">
            <div>
              <div className="label">Фокус</div>
              <div className="v">{dist.toFixed(2)} м</div>
            </div>
            <div>
              <div className="label">ГРІП</div>
              <div className="v">
                {Number.isFinite(dof.total)
                  ? `${(dof.total * 100).toFixed(0)} см`
                  : "∞"}
              </div>
            </div>
            <div>
              <div className="label">Ближня межа</div>
              <div className="v">{fmtM(dof.near)}</div>
            </div>
            <div>
              <div className="label">Дальня межа</div>
              <div className="v">{fmtM(dof.far)}</div>
            </div>
          </div>
          <p className="note">
            Розмиття за глибиною різкості рахується у фотореальному режимі Shot
            (path tracing).
          </p>
        </div>
      </div>

      <PrismSection />
      <ShotSection />
    </>
  );
}

function ShotSection() {
  const ss = useScene((s) => s.shotSettings);
  const up = useScene((s) => s.updateShotSettings);
  return (
    <div className="section">
      <SectionHead fr="FR.05" title="Точний кадр" />
      <div className="rows">
        <p className="note">
          «Зробити кадр» (Space) зберігає те, що у видошукачі, миттєво. «Точний
          кадр» (Shift+Space) рахує як справжнє фото: відбите світло від стін і
          відбивачів, мʼякі тіні, відблиски.
        </p>
        {
          <>
            <Field label="Якість">
              <Segmented
                full
                small
                value={String(ss.samples)}
                onChange={(v) => up({ samples: Number(v) })}
                options={[
                  { id: "32", label: "Чернетка" },
                  { id: "128", label: "Стандарт" },
                  { id: "512", label: "Фінал" },
                  { id: "2048", label: "Макс." },
                ]}
              />
            </Field>
            <Field label="Роздільна здатність (довша сторона)">
              <Segmented
                full
                small
                value={String(ss.longSide)}
                onChange={(v) => up({ longSide: Number(v) })}
                options={[
                  { id: "1080", label: "1080" },
                  { id: "1600", label: "1600" },
                  { id: "2400", label: "2400" },
                  { id: "4000", label: "4000" },
                  { id: "6000", label: "6000" },
                ]}
              />
            </Field>
            <Slider
              label="Відбиття (відскоки променя)"
              value={ss.bounces}
              min={2}
              max={12}
              step={1}
              digits={0}
              onChange={(bounces) => up({ bounces })}
            />
            <p className="note">
              Кадр рахується як справжнє фото, тому це займає час: «Стандарт» на
              1600 — зазвичай 1–2 хвилини. Шум прибирається автоматично. Для
              швидкої перевірки — «Чернетка» або 1080. Під час рендеру можна
              натиснути «Зберегти зараз».
            </p>
          </>
        }
      </div>
    </div>
  );
}

function PrismSection() {
  const pr = useScene((s) => s.camera.prism);
  const up = useScene((s) => s.updatePrism);
  return (
    <div className="section">
      <SectionHead
        fr="FR.04"
        title="Призма перед обʼєктивом"
        right={
          <button
            className={"chip" + (pr.enabled ? " active" : "")}
            onClick={() => up({ enabled: !pr.enabled })}
          >
            {pr.enabled ? "Увімк." : "Вимк."}
          </button>
        }
      />
      {pr.enabled ? (
        <div className="rows">
          <Slider
            label="Сила відблиску"
            value={pr.strength}
            min={0}
            max={1}
            step={0.01}
            format={(v) => `${Math.round(v * 100)}%`}
            accent
            onChange={(strength) => up({ strength })}
          />
          <Slider
            label="Кут ребра"
            value={pr.angle}
            min={-180}
            max={180}
            step={1}
            digits={0}
            unit="°"
            onChange={(angle) => up({ angle })}
          />
          <Slider
            label="Перекриття кадру"
            value={pr.coverage}
            min={0.05}
            max={0.6}
            step={0.01}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(coverage) => up({ coverage })}
          />
          <Slider
            label="Веселка (дисперсія)"
            value={pr.dispersion}
            min={0}
            max={1}
            step={0.01}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(dispersion) => up({ dispersion })}
          />
          <p className="note">
            Скляна призма біля краю обʼєктива: віддзеркалює частину сцени в кадр
            і розкладає світло в спектр. Видно у видошукачі, виді з камери й
            знімках.
          </p>
        </div>
      ) : (
        <div className="rows">
          <p className="note">
            Додай призму, щоб отримати веселкові відблиски й «примару» сцени по
            краю кадру.
          </p>
        </div>
      )}
    </div>
  );
}

function ModelInspector({ m, joint }: { m: ModelItem; joint: JointId | null }) {
  const st = useScene();
  const up = st.updateModel;
  const set = (p: Partial<ModelItem>) => up(m.id, p);
  const pose = getPose(m.poseId);
  const isGlb = m.kind === "glb";
  const seatProp = pose.seat;
  const hasSeat = st.props.some((p) => {
    const d = getProp(p.type);
    return (
      d.seat &&
      Math.hypot(p.position[0] - m.position[0], p.position[2] - m.position[2]) <
        0.5
    );
  });
  const head = m.pose.head;
  const setHead = (i: number, v: number) =>
    st.updateJoint(
      m.id,
      "head",
      head.map((x, k) => (k === i ? v : x)) as Euler3,
    );
  const groups = ["Стоячи", "Fashion", "Сидячи"] as const;
  return (
    <>
      <div className="section">
        <SectionHead fr="FR.01" title={isGlb ? "Модель .glb" : "Модель"} />
        <div className="rows">
          {!isGlb && (
            <Segmented
              full
              value={m.variant}
              onChange={(variant) => set({ variant })}
              options={[
                { id: "female", label: "Жіночий" },
                { id: "male", label: "Чоловічий" },
              ]}
            />
          )}
          {isGlb && (
            <Field label="Назва">
              <input
                className="select"
                value={m.name}
                onChange={(e) => set({ name: e.target.value })}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </Field>
          )}
          <Slider
            label="Зріст"
            value={m.height}
            min={0.3}
            max={2.1}
            step={0.01}
            unit="м"
            accent
            onChange={(height) => set({ height })}
          />
          <Slider
            label="Поворот"
            value={m.rotationY}
            min={-180}
            max={180}
            step={1}
            digits={0}
            unit="°"
            onChange={(rotationY) => set({ rotationY })}
          />
          <div className="row2">
            <Slider
              label="X"
              value={m.position[0]}
              min={-4}
              max={4}
              step={0.01}
              unit="м"
              onChange={(x) => set({ position: [x, 0, m.position[2]] })}
            />
            <Slider
              label="Z"
              value={m.position[2]}
              min={-2}
              max={5}
              step={0.01}
              unit="м"
              onChange={(z) => set({ position: [m.position[0], 0, z] })}
            />
          </div>
          {isGlb ? (
            <>
              <Field label="Матеріали">
                <Segmented
                  full
                  small
                  value={m.glbMaterial ?? "original"}
                  onChange={(glbMaterial) => set({ glbMaterial })}
                  options={[
                    { id: "original", label: "Оригінальні" },
                    { id: "grey", label: "Сірий 18%" },
                  ]}
                />
              </Field>
              {(m.glbMaterial ?? "original") === "original" && (
                <>
                  <Slider
                    label="Просвічування шкіри й волосся"
                    value={modelTranslucency(m)}
                    min={0}
                    max={1}
                    step={0.05}
                    digits={2}
                    onChange={(translucency) => set({ translucency })}
                  />
                  <p className="note">
                    Контрове світло проходить крізь тонкі місця: вуха, крила
                    носа, пальці, пасма волосся. Шкіра світиться червонуватим
                    (кров під шкірою), волосся — теплим ореолом. 0 — вимкнено,
                    для гіпсу чи пластику.
                  </p>
                </>
              )}
            </>
          ) : (
            <Field label="Матеріал (шкіра)">
              <Swatches
                value={m.skinColor}
                onChange={(skinColor) => set({ skinColor })}
                options={[
                  { hex: "#9a958f", name: "Нейтральний сірий" },
                  { hex: "#e6e2db", name: "Білий гіпс" },
                  { hex: "#e3bfa6", name: "Світла шкіра" },
                  { hex: "#c79f84", name: "Тепла шкіра" },
                  { hex: "#8a5f45", name: "Смаглява шкіра" },
                  { hex: "#4a3226", name: "Темна шкіра" },
                ]}
              />
            </Field>
          )}
        </div>
      </div>

      <div className="section">
        <SectionHead
          fr="FR.02"
          title="Поза"
          right={
            <span
              className="mono"
              style={{ fontSize: 10.5, color: "var(--text-3)" }}
            >
              {m.poseId === "custom" ? "своя" : pose.name}
            </span>
          }
        />
        <div className="rows">
          {groups.map((g) => (
            <Field key={g} label={g}>
              <div className="pose-list">
                {POSES.filter((p) => p.group === g).map((p) => (
                  <button
                    key={p.id}
                    className={"surface" + (m.poseId === p.id ? " active" : "")}
                    onClick={() => st.setPose(m.id, p.id)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </Field>
          ))}
          {seatProp && !hasSeat && (
            <button
              className="btn"
              onClick={() =>
                st.addProp(seatProp, [m.position[0], 0, m.position[2] - 0.12])
              }
            >
              Поставити{" "}
              {seatProp === "cube"
                ? "куб"
                : seatProp === "chair"
                  ? "стілець"
                  : "табурет"}{" "}
              під модель
            </button>
          )}
          {m.hipDrop > 0 && (
            <Slider
              label="Висота сидіння (опускання тазу)"
              value={m.hipDrop}
              min={0}
              max={0.9}
              step={0.01}
              unit="м"
              onChange={(hipDrop) => set({ hipDrop })}
            />
          )}
          {isGlb && (
            <p className="note">
              Пози застосовуються до скелета зі стандартними іменами кісток
              (Mixamo, MPFB). Інакше модель стоїть у своїй позі, працює погляд і
              поворот.
            </p>
          )}
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.03" title="Голова і погляд" />
        <div className="rows">
          <Segmented
            full
            small
            value={m.gaze}
            onChange={(gaze) => set({ gaze })}
            options={[
              { id: "pose", label: "За позою" },
              { id: "camera", label: "У камеру" },
            ]}
          />
          {m.gaze === "pose" && (
            <>
              <Slider
                label="Поворот голови"
                value={head[1]}
                min={-80}
                max={80}
                step={1}
                digits={0}
                unit="°"
                onChange={(v) => setHead(1, v)}
              />
              <Slider
                label="Нахил (вниз +)"
                value={head[0]}
                min={-40}
                max={45}
                step={1}
                digits={0}
                unit="°"
                onChange={(v) => setHead(0, v)}
              />
              <Slider
                label="Нахил до плеча"
                value={head[2]}
                min={-35}
                max={35}
                step={1}
                digits={0}
                unit="°"
                onChange={(v) => setHead(2, v)}
              />
            </>
          )}
          {m.gaze === "camera" && (
            <p className="note">
              Голова повертається до обʼєктива в межах руху шиї (±75° / ±40°).
            </p>
          )}
        </div>
      </div>

      <div className="section">
        <SectionHead
          fr="FR.04"
          title={joint ? JOINT_NAMES[joint] : "Суглоби"}
        />
        <div className="rows">
          {joint ? (
            <>
              {(["X", "Y", "Z"] as const).map((ax, i) => (
                <Slider
                  key={ax}
                  label={`Обертання ${ax}`}
                  value={m.pose[joint][i]}
                  min={-180}
                  max={180}
                  step={1}
                  digits={0}
                  unit="°"
                  onChange={(v) =>
                    st.updateJoint(
                      m.id,
                      joint,
                      m.pose[joint].map((x, k) => (k === i ? v : x)) as Euler3,
                    )
                  }
                />
              ))}
              <div className="row2">
                <button
                  className="btn"
                  onClick={() => st.updateJoint(m.id, joint, REST[joint])}
                >
                  Скинути суглоб
                </button>
                <button
                  className="btn"
                  onClick={() => st.select({ type: "model", id: m.id })}
                >
                  До моделі
                </button>
              </div>
            </>
          ) : (
            <>
              <select
                className="select"
                value=""
                onChange={(e) =>
                  e.target.value &&
                  st.select({
                    type: "joint",
                    id: m.id,
                    joint: e.target.value as JointId,
                  })
                }
              >
                <option value="">Вибрати суглоб…</option>
                {(Object.keys(JOINT_NAMES) as JointId[]).map((j) => (
                  <option key={j} value={j}>
                    {JOINT_NAMES[j]}
                  </option>
                ))}
              </select>
              <p className="note">
                {isGlb
                  ? "Кути суглобів переносяться на скелет моделі."
                  : "Або клік по кісточці на моделі — гізмо обертання суглоба."}
              </p>
            </>
          )}
        </div>
      </div>

      {!isGlb && (
        <div className="section">
          <SectionHead fr="FR.05" title="Одяг" />
          <div className="rows">
            <Segmented
              full
              small
              value={m.outfit}
              onChange={(outfit) => set({ outfit })}
              options={[
                { id: "none", label: "Без одягу" },
                { id: "top", label: "Топ" },
                { id: "body", label: "Боді" },
              ]}
            />
            {m.outfit !== "none" && (
              <Swatches
                value={m.clothColor}
                onChange={(clothColor) => set({ clothColor })}
                options={[
                  { hex: "#1b1b1d", name: "Чорний" },
                  { hex: "#f1efe9", name: "Білий" },
                  { hex: "#8e1712", name: "Червоний" },
                  { hex: "#28344f", name: "Темно-синій" },
                  { hex: "#b59a74", name: "Беж" },
                ]}
              />
            )}
          </div>
        </div>
      )}
      {isGlb && <MorphSection m={m} />}
    </>
  );
}

function MorphSection({ m }: { m: ModelItem }) {
  const names = useGlbMorphs(m.assetId);
  const up = useScene((s) => s.updateModel);
  if (!names.length) return null;
  return (
    <div className="section">
      <SectionHead fr="FR.05" title="Вираз (морф-таргети)" />
      <div className="rows">
        {names.slice(0, 16).map((n) => (
          <Slider
            key={n}
            label={n}
            value={(m.morphs ?? {})[n] ?? 0}
            min={0}
            max={1}
            step={0.01}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) =>
              up(m.id, { morphs: { ...(m.morphs ?? {}), [n]: v } })
            }
          />
        ))}
      </div>
    </div>
  );
}

export function Inspector() {
  const sel = useScene((s) => s.selection);
  const light = useScene((s) =>
    sel?.type === "light" ? s.lights.find((l) => l.id === sel.id) : undefined,
  );
  const model = useScene((s) =>
    sel?.type === "model" || sel?.type === "joint"
      ? s.models.find((m) => m.id === sel.id)
      : undefined,
  );
  const prop = useScene((s) =>
    sel?.type === "prop" ? s.props.find((m) => m.id === sel.id) : undefined,
  );
  const panel = useScene((s) =>
    sel?.type === "panel" ? s.panels.find((m) => m.id === sel.id) : undefined,
  );
  const removeSelected = useScene((s) => s.removeSelected);
  const duplicate = useScene((s) => s.duplicateSelected);
  const title =
    !sel || sel.type === "studio"
      ? "Студія"
      : sel.type === "camera"
        ? "Камера"
        : sel.type === "model" || sel.type === "joint"
          ? model?.name
          : sel.type === "prop"
            ? prop && propLabel(prop)
            : sel.type === "panel"
              ? panel && panelLabel(panel)
              : light && lightLabel(light);

  return (
    <div className="inspector-scroll">
      <div
        className="panel-head"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
        }}
      >
        <div>
          <div className="label">
            <span className="fr">INS</span> — ІНСПЕКТОР
          </div>
          <h2 className="panel-title" style={{ fontSize: 22 }}>
            {title}
          </h2>
        </div>
        {(sel?.type === "light" ||
          sel?.type === "model" ||
          sel?.type === "panel" ||
          sel?.type === "prop") && (
          <div className="header-group">
            <button
              className="btn icon ghost"
              onClick={duplicate}
              title="Дублювати (Ctrl+D)"
            >
              {Icon.copy}
            </button>
            <button
              className="btn icon ghost"
              onClick={removeSelected}
              title="Видалити (Delete)"
            >
              {Icon.trash}
            </button>
          </div>
        )}
      </div>
      {(!sel || sel.type === "studio") && <StudioInspector />}
      {sel?.type === "camera" && <CameraInspector />}
      {model && (
        <ModelInspector
          m={model}
          joint={sel?.type === "joint" ? sel.joint : null}
        />
      )}
      {prop && <PropInspector p={prop} />}
      {light && <LightInspector l={light} />}
      {panel && <PanelInspector p={panel} />}
    </div>
  );
}
