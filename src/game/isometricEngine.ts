import { Application, Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import {
  BUILDINGS_DATA,
  getBuildingDamage,
  getBuildingHp,
  getHeroStats,
  GRID_SIZE,
  HERO_MAP,
  WAVES_DATA,
} from './catalog';
import {
  ensureHeroAssetLoaded,
  getAssetRevision,
  onAssetLoaded,
  preloadReadyAssets,
  resolveBuildingSprite,
  resolveHeroSprite,
} from './assetLoader';
import { formatCompact, formatCountdown, gridToScreen, HALF_TILE_H, HALF_TILE_W, screenToGrid } from './isoMath';
import { soundEngine } from './sound';
import { useGameStore } from '../store/gameStore';
import type { BuildingInstance, HeroInstance } from './types';

interface FloatingText {
  text: Text;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  radius: number;
  life: number;
  maxLife: number;
}

interface Projectile {
  x: number;
  y: number;
  tx: number;
  ty: number;
  targetEnemyId: string;
  speed: number;
  damage: number;
  color: number;
  splashRadius: number;
  kind: 'arrow' | 'cannon' | 'bolt';
}

interface BattleEnemy {
  id: string;
  kind: 'raider' | 'archer' | 'brute';
  gx: number;
  gy: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  color: number;
  atkCooldown: number;
  phase: number;
}

interface BattleBuilding {
  id: string;
  type: BuildingInstance['type'];
  gx: number;
  gy: number;
  fw: number;
  fh: number;
  hp: number;
  maxHp: number;
  damage: number;
  range: number;
  cooldownMs: number;
  timerMs: number;
  splashRadius: number;
  projectileType: 'arrow' | 'cannon';
  heroTemplateId?: string;
}

interface BubbleHitTarget {
  buildingId: string;
  kind: 'gold' | 'aether' | 'relic';
  screenX: number;
  screenY: number;
  radius: number;
}

export class IsometricEngine {
  private app: Application;
  private worldContainer = new Container();
  private terrainLayer = new Container();
  private overlayLayer = new Container();
  private shadowLayer = new Container();
  private entityLayer = new Container();
  private fxLayer = new Container();
  private bubbleLayer = new Container();
  private battleGraphics = new Graphics();
  private ghostGraphics = new Graphics();
  private hoverGraphics = new Graphics();

  private camX = 0;
  private camY = 0;
  private zoom = 0.72;
  private shakeTime = 0;
  private shakeMag = 0;

  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private camStartX = 0;
  private camStartY = 0;
  private hoverGridX = -1;
  private hoverGridY = -1;

  private bubbleTargets: BubbleHitTarget[] = [];
  private bubbleRenderKey = '';
  private buildingRenderKey = '';
  private buildingSprites = new Map<string, { container: Container; sprite: Sprite; baseScale: number; progressBg?: Graphics; progressFg?: Graphics; timerText?: Text }>();
  private heroFigures: Array<{ sprite: Sprite; baseScale: number; baseY: number; phase: number; flipX: number }> = [];
  private popTimers = new Map<string, number>();
  private lastKnownBuildingIds = new Set<string>();
  private lastSelectedId: string | null = null;
  private floatingTexts: FloatingText[] = [];
  private particles: Particle[] = [];
  private projectiles: Projectile[] = [];

  private battleActive = false;
  private battleWave = 1;
  private battleEnemies: BattleEnemy[] = [];
  private battleBuildings: BattleBuilding[] = [];
  private battleTotalEnemies = 0;
  private battleDefeated = 0;
  private battleSpawnTimer = 0;
  private battlePendingSpawns: Array<Omit<BattleEnemy, 'id' | 'gx' | 'gy' | 'atkCooldown' | 'phase'>> = [];
  private hudSyncAccum = 0;

  private lastZoomSeq = 0;
  private lastCenterSeq = 0;
  private lastBattleSeq = 0;
  private elapsedSec = 0;
  private epochTickAccum = 0;
  private destroyed = false;
  private hostEl: HTMLElement;
  private unsubscribeAssets: (() => void) | null = null;
  private lastHeroLoadKey = '';

  constructor(hostEl: HTMLElement) {
    this.hostEl = hostEl;
    this.app = new Application();
  }

  public async mount(): Promise<void> {
    await this.app.init({
      resizeTo: this.hostEl,
      backgroundColor: 0x3b6e29,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    if (this.destroyed) {
      this.app.destroy(true, { children: true });
      return;
    }

    this.hostEl.appendChild(this.app.canvas);
    this.app.canvas.style.display = 'block';
    this.app.canvas.style.touchAction = 'none';

    this.worldContainer.addChild(
      this.terrainLayer,
      this.overlayLayer,
      this.shadowLayer,
      this.entityLayer,
      this.battleGraphics,
      this.fxLayer,
      this.bubbleLayer,
    );
    this.overlayLayer.addChild(this.hoverGraphics, this.ghostGraphics);
    this.app.stage.addChild(this.worldContainer);

    this.drawTerrain();
    this.centerOnCitadel();

    // Refresh sprites immediately when any ready:true WebP texture finishes loading
    this.unsubscribeAssets = onAssetLoaded(() => {
      if (!this.destroyed) {
        this.syncBuildings(true);
      }
    });
    void preloadReadyAssets();

    this.syncBuildings(true);
    this.bindInput();

    this.app.ticker.add(this.update, this);
  }

  private drawTerrain() {
    const g = new Graphics();
    // Outer deep emerald valley frame
    const top = gridToScreen(0, 0);
    const right = gridToScreen(GRID_SIZE, 0);
    const bottom = gridToScreen(GRID_SIZE, GRID_SIZE);
    const left = gridToScreen(0, GRID_SIZE);

    // Subtle cliff skirt depth below map
    g.poly([left.x, left.y, bottom.x, bottom.y, bottom.x, bottom.y + 42, left.x, left.y + 42]).fill(0x5b4636);
    g.poly([bottom.x, bottom.y, right.x, right.y, right.x, right.y + 42, bottom.x, bottom.y + 42]).fill(0x463529);

    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        const pN = gridToScreen(gx, gy);
        const pE = gridToScreen(gx + 1, gy);
        const pS = gridToScreen(gx + 1, gy + 1);
        const pW = gridToScreen(gx, gy + 1);

        const isBorder = gx < 2 || gy < 2 || gx >= GRID_SIZE - 2 || gy >= GRID_SIZE - 2;
        const isRoad =
          ((gx === 19 || gx === 20) && gy >= 6 && gy <= 34) ||
          ((gy === 19 || gy === 20) && gx >= 6 && gx <= 34);
        const isPlaza = gx >= 14 && gx <= 25 && gy >= 14 && gy <= 25;

        let color: number;
        if (isBorder) {
          color = (gx + gy) % 2 === 0 ? 0x457d2f : 0x3d7029;
        } else if (isRoad) {
          color = (gx + gy) % 2 === 0 ? 0xd2b87e : 0xc6ab70;
        } else if (isPlaza) {
          color = (gx + gy) % 2 === 0 ? 0x82c249 : 0x76b640;
        } else {
          color = (gx + gy) % 2 === 0 ? 0x74b53c : 0x67a733;
        }

        g.poly([pN.x, pN.y, pE.x, pE.y, pS.x, pS.y, pW.x, pW.y]).fill(color);
        if (!isBorder) {
          g.poly([pN.x, pN.y, pE.x, pE.y, pS.x, pS.y, pW.x, pW.y]).stroke({
            width: 0.7,
            color: 0x3a6423,
            alpha: 0.16,
          });
        }
      }
    }

    // Scenic spawn-gate banners outside the 4 roads
    const spawnGates: Array<[number, number]> = [
      [19.5, 5],
      [19.5, 34],
      [5, 19.5],
      [34, 19.5],
    ];
    for (const [gx, gy] of spawnGates) {
      const pt = gridToScreen(gx, gy);
      g.circle(pt.x, pt.y, 18).fill({ color: 0xb45309, alpha: 0.28 }).stroke({ width: 2, color: 0x2b1b17, alpha: 0.45 });
    }

    this.terrainLayer.addChild(g);
    void top;
  }

  private centerOnCitadel() {
    const center = gridToScreen(19.5, 19.5);
    this.camX = center.x;
    this.camY = center.y + 18;
    const vw = this.hostEl.clientWidth || 1280;
    const vh = this.hostEl.clientHeight || 720;
    const fit = Math.min(vw / 1850, vh / 1080);
    this.zoom = Math.max(0.46, Math.min(0.88, fit * 1.15));
    this.applyCamera();
  }

  private applyCamera() {
    const vw = this.app.renderer.width / (this.app.renderer.resolution || 1);
    const vh = this.app.renderer.height / (this.app.renderer.resolution || 1);
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      sx = (Math.random() - 0.5) * this.shakeMag * 2;
      sy = (Math.random() - 0.5) * this.shakeMag * 2;
    }
    this.worldContainer.scale.set(this.zoom);
    this.worldContainer.position.set(vw / 2 - this.camX * this.zoom + sx, vh / 2 - this.camY * this.zoom + sy);
  }

  private clientToWorld(clientX: number, clientY: number): { wx: number; wy: number } {
    const rect = this.app.canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    return {
      wx: (lx - this.worldContainer.x) / this.zoom,
      wy: (ly - this.worldContainer.y) / this.zoom,
    };
  }

  private bindInput() {
    const canvas = this.app.canvas;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.camStartX = this.camX;
      this.camStartY = this.camY;
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const { wx, wy } = this.clientToWorld(e.clientX, e.clientY);
      const g = screenToGrid(wx, wy);
      this.hoverGridX = Math.floor(g.x);
      this.hoverGridY = Math.floor(g.y);

      if (!this.isDragging) return;
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      if (Math.hypot(dx, dy) > 6) {
        this.dragMoved = true;
      }
      if (this.dragMoved) {
        this.camX = this.camStartX - dx / this.zoom;
        this.camY = this.camStartY - dy / this.zoom;
        this.clampCamera();
        this.applyCamera();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      if (!this.dragMoved) {
        const { wx, wy } = this.clientToWorld(e.clientX, e.clientY);
        this.handleCanvasTap(wx, wy);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      this.zoom = Math.max(0.36, Math.min(1.45, this.zoom * factor));
      this.applyCamera();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    this.cleanupFns.push(() => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    });
  }

  private cleanupFns: Array<() => void> = [];

  private clampCamera() {
    const center = gridToScreen(20, 20);
    this.camX = Math.max(center.x - 1600, Math.min(center.x + 1600, this.camX));
    this.camY = Math.max(center.y - 900, Math.min(center.y + 900, this.camY));
  }

  private handleCanvasTap(wx: number, wy: number) {
    const st = useGameStore.getState();
    if (this.battleActive) return;

    // 1. Check floating harvest bubbles first (generous tap radius)
    for (const bt of this.bubbleTargets) {
      const by = bt.screenY + this.bubbleLayer.y;
      if (Math.hypot(wx - bt.screenX, wy - by) <= bt.radius) {
        if (bt.kind === 'relic') {
          if (st.collectDailyRelic()) {
            this.spawnFloatingText(bt.screenX, by - 12, '+60 Shards', 0xe879f9);
            this.spawnBurst(bt.screenX, bt.screenY, 0xe879f9, 14);
          }
          return;
        }
        const amount = st.collectBuildingBubble(bt.buildingId);
        if (amount > 0) {
          const color = bt.kind === 'gold' ? 0xfacc15 : 0x38bdf8;
          this.spawnFloatingText(bt.screenX, bt.screenY - 12, `+${formatCompact(amount)}`, color);
          this.spawnBurst(bt.screenX, bt.screenY, color, 10);
          return;
        }
      }
    }

    const g = screenToGrid(wx, wy);
    const gx = Math.floor(g.x);
    const gy = Math.floor(g.y);

    // 2. Placement mode
    if (st.placementType) {
      st.placeBuildingAt(st.placementType, gx, gy);
      return;
    }

    // 3. Move building mode
    if (st.movingBuildingId) {
      st.moveBuildingTo(st.movingBuildingId, gx, gy);
      return;
    }

    // 4. Select building under cursor
    const hit = st.buildings.find((b) => {
      const def = BUILDINGS_DATA[b.type];
      if (!def) return false;
      return gx >= b.gridX && gx < b.gridX + def.footprintW && gy >= b.gridY && gy < b.gridY + def.footprintH;
    });

    if (hit) {
      if (hit.type === 'astral_altar') {
        st.setActiveModal('altar');
      } else {
        st.selectBuilding(hit.id);
      }
    } else {
      st.selectBuilding(null);
    }
  }

  private spawnFloatingText(x: number, y: number, label: string, color: number) {
    const t = new Text({
      text: label,
      style: new TextStyle({
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: 22,
        fontWeight: '800',
        fill: color,
        stroke: { color: 0x2b1b17, width: 4 },
      }),
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    this.fxLayer.addChild(t);
    this.floatingTexts.push({ text: t, vx: (Math.random() - 0.5) * 18, vy: -58, life: 0, maxLife: 1.05 });
  }

  private spawnBurst(x: number, y: number, color: number, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 45 + Math.random() * 85;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 20,
        color,
        radius: 3.5 + Math.random() * 3.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  private computeWallMask(b: BuildingInstance, wallSet: Set<string>): number {
    let mask = 0;
    if (wallSet.has(`${b.gridX},${b.gridY - 1}`)) mask |= 1;
    if (wallSet.has(`${b.gridX + 1},${b.gridY}`)) mask |= 2;
    if (wallSet.has(`${b.gridX},${b.gridY + 1}`)) mask |= 4;
    if (wallSet.has(`${b.gridX - 1},${b.gridY}`)) mask |= 8;
    return mask;
  }

  private syncBuildings(force = false) {
    const st = useGameStore.getState();

    // Trigger lazy load on-demand for owned heroes when marked ready:true in manifest
    const heroLoadKey = st.heroes.map((h) => h.templateId).sort().join(',');
    if (heroLoadKey !== this.lastHeroLoadKey) {
      this.lastHeroLoadKey = heroLoadKey;
      const uniqueIds = new Set(st.heroes.map((h) => h.templateId));
      uniqueIds.forEach((templateId) => {
        void ensureHeroAssetLoaded(templateId);
      });
    }

    const key =
      st.buildings
        .map((b) => `${b.id}:${b.gridX},${b.gridY},${b.level},${b.upgradeEndsAtMs > 0 ? 1 : 0},${b.assignedHeroId ?? ''}`)
        .join('|') + `|sel:${st.selectedBuildingId ?? ''}|rev:${getAssetRevision()}`;

    if (!force && key === this.buildingRenderKey) return;
    this.buildingRenderKey = key;

    // Track newly placed or newly selected buildings for a brief tactile pop animation
    const currentIds = new Set<string>(st.buildings.map((b) => b.id));
    if (this.lastKnownBuildingIds.size > 0) {
      currentIds.forEach((id) => {
        if (!this.lastKnownBuildingIds.has(id)) this.popTimers.set(id, 0.24);
      });
    }
    this.lastKnownBuildingIds = currentIds;
    if (st.selectedBuildingId && st.selectedBuildingId !== this.lastSelectedId) {
      this.popTimers.set(st.selectedBuildingId, 0.2);
    }
    this.lastSelectedId = st.selectedBuildingId;

    // Clear previous shadowLayer & entityLayer cleanly
    this.shadowLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.entityLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.buildingSprites.clear();
    this.heroFigures = [];

    const wallSet = new Set<string>();
    for (const b of st.buildings) {
      if (b.type === 'wall') wallSet.add(`${b.gridX},${b.gridY}`);
    }

    const sorted = [...st.buildings].sort((a, b) => {
      const defA = BUILDINGS_DATA[a.type];
      const defB = BUILDINGS_DATA[b.type];
      const depthA = a.gridX + a.gridY + (defA.footprintW + defA.footprintH) * 0.45;
      const depthB = b.gridX + b.gridY + (defB.footprintW + defB.footprintH) * 0.45;
      return depthA - depthB;
    });

    const heroMap = new Map<string, HeroInstance>(st.heroes.map((h) => [h.id, h]));

    for (const b of sorted) {
      const def = BUILDINGS_DATA[b.type];
      if (!def) continue;
      const mask = b.type === 'wall' ? this.computeWallMask(b, wallSet) : 0;
      const texInfo = resolveBuildingSprite(b.type, b.level, mask);
      const baseScale = texInfo.scale ?? 1;
      const pos = gridToScreen(b.gridX, b.gridY);

      // Render separate WebP shadow strictly beneath buildings & heroes
      if (texInfo.shadowTexture) {
        const shadowSprite = new Sprite(texInfo.shadowTexture);
        shadowSprite.position.set(pos.x, pos.y);
        shadowSprite.anchor.set(texInfo.anchorX, texInfo.anchorY);
        shadowSprite.scale.set(baseScale);
        this.shadowLayer.addChild(shadowSprite);
      }

      const container = new Container();
      container.position.set(pos.x, pos.y);

      // Selected highlight diamond beneath building
      if (st.selectedBuildingId === b.id) {
        const hl = new Graphics();
        const pN = gridToScreen(0, 0);
        const pE = gridToScreen(def.footprintW, 0);
        const pS = gridToScreen(def.footprintW, def.footprintH);
        const pW = gridToScreen(0, def.footprintH);
        hl.poly([pN.x, pN.y, pE.x, pE.y, pS.x, pS.y, pW.x, pW.y])
          .fill({ color: 0xfde047, alpha: 0.25 })
          .stroke({ width: 4, color: 0xfef08a });
        container.addChild(hl);
      }

      const sprite = new Sprite(texInfo.texture);
      sprite.anchor.set(texInfo.anchorX, texInfo.anchorY);
      sprite.scale.set(baseScale);
      container.addChild(sprite);

      // Draw stationed Hero figure on pedestal (prefers lazy-loaded WebP if ready:true)
      if (b.type === 'hero_pedestal' && b.assignedHeroId) {
        const hero = heroMap.get(b.assignedHeroId);
        const tpl = hero ? HERO_MAP[hero.templateId] : null;
        if (hero && tpl) {
          const centerOffset = gridToScreen(def.footprintW / 2, def.footprintH / 2);
          const heroAsset = resolveHeroSprite(tpl.id);
          const heroScale = heroAsset?.scale ?? 1;
          if (heroAsset?.shadowTexture) {
            const heroShadow = new Sprite(heroAsset.shadowTexture);
            heroShadow.position.set(pos.x + centerOffset.x, pos.y + centerOffset.y - 22);
            heroShadow.anchor.set(heroAsset.anchorX, heroAsset.anchorY);
            heroShadow.scale.set(heroScale * 1.15);
            this.shadowLayer.addChild(heroShadow);
          }
          const fig = this.createHeroFigure(tpl.accentColor, tpl.name, hero.level, heroAsset, b.gridX + b.gridY);
          fig.position.set(centerOffset.x, centerOffset.y - 22);
          container.addChild(fig);
        }
      }

      // Level plate badge on core/defense/resource buildings (never walls/trees)
      if (b.type !== 'wall' && b.type !== 'pine_tree' && b.type !== 'lantern_statue') {
        const centerOffset = gridToScreen(def.footprintW / 2, def.footprintH / 2);
        const lvlText = new Text({
          text: `Lv.${b.level}`,
          style: new TextStyle({
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: 13,
            fontWeight: '800',
            fill: 0xfff6df,
            stroke: { color: 0x2b1b17, width: 3.5 },
          }),
        });
        lvlText.anchor.set(0.5);
        lvlText.position.set(centerOffset.x, centerOffset.y + (def.footprintH * HALF_TILE_H) * 0.62);
        container.addChild(lvlText);
      }

      // Upgrade progress bar container
      let progressBg: Graphics | undefined;
      let progressFg: Graphics | undefined;
      let timerText: Text | undefined;
      if (b.upgradeEndsAtMs > Date.now()) {
        const centerOffset = gridToScreen(def.footprintW / 2, def.footprintH / 2);
        progressBg = new Graphics();
        progressBg.roundRect(centerOffset.x - 42, centerOffset.y - 106, 84, 14, 5).fill(0x2b1b17).stroke({ width: 1.5, color: 0xf5c542 });
        progressFg = new Graphics();
        timerText = new Text({
          text: formatCountdown(b.upgradeEndsAtMs - Date.now()),
          style: new TextStyle({
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: 12,
            fontWeight: '800',
            fill: 0xfef08a,
            stroke: { color: 0x2b1b17, width: 3 },
          }),
        });
        timerText.anchor.set(0.5);
        timerText.position.set(centerOffset.x, centerOffset.y - 118);
        container.addChild(progressBg, progressFg, timerText);
      }

      this.entityLayer.addChild(container);
      this.buildingSprites.set(b.id, { container, sprite, baseScale, progressBg, progressFg, timerText });
    }
  }

  private createHeroFigure(
    colorHex: string,
    name: string,
    level: number,
    heroAsset?: { texture: Sprite['texture']; anchorX: number; anchorY: number; scale?: number } | null,
    phaseSeed = 0,
  ): Container {
    const c = new Container();
    const numeric = Number.parseInt(colorHex.replace('#', ''), 16) || 0xf59e0b;

    if (heroAsset) {
      const aura = new Graphics();
      aura.ellipse(0, 8, 22, 11).fill({ color: numeric, alpha: 0.28 }).stroke({ width: 2, color: numeric });
      c.addChild(aura);

      const spr = new Sprite(heroAsset.texture);
      const baseScale = heroAsset.scale ?? 0.46;
      spr.anchor.set(heroAsset.anchorX, heroAsset.anchorY);
      spr.scale.set(baseScale);
      c.addChild(spr);
      this.heroFigures.push({
        sprite: spr,
        baseScale,
        baseY: spr.y,
        phase: phaseSeed * 0.7,
        flipX: 1,
      });
    } else {
      const g = new Graphics();
      // Aura ring
      g.ellipse(0, 8, 22, 11).fill({ color: numeric, alpha: 0.3 }).stroke({ width: 2, color: numeric });
      // Cloak & torso
      g.roundRect(-12, -30, 24, 32, 8).fill(numeric).stroke({ width: 2.4, color: 0x2b1b17 });
      // Head
      g.circle(0, -40, 12).fill(0xfde68a).stroke({ width: 2.4, color: 0x2b1b17 });
      // Crown/helm highlight
      g.arc(0, -42, 12, Math.PI, 0).fill(0xfff6df).stroke({ width: 1.8, color: 0x2b1b17 });
      c.addChild(g);
    }

    const lbl = new Text({
      text: `${name} · ${level}`,
      style: new TextStyle({
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: 11,
        fontWeight: '800',
        fill: 0xfff6df,
        stroke: { color: 0x2b1b17, width: 3 },
      }),
    });
    lbl.anchor.set(0.5);
    lbl.position.set(0, -82);
    c.addChild(lbl);
    return c;
  }

  private updateBubbles() {
    const bob = Math.sin(this.elapsedSec * 3.4) * 5;
    this.bubbleLayer.y = bob;

    if (this.battleActive) {
      if (this.bubbleRenderKey !== '__battle__') {
        this.bubbleRenderKey = '__battle__';
        this.bubbleLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.bubbleTargets = [];
      }
      return;
    }

    const st = useGameStore.getState();
    const now = Date.now();
    const relicReady = now >= st.dailyRelicReadyAtMs;

    const parts: string[] = [relicReady ? 'R1' : 'R0'];
    for (const b of st.buildings) {
      const def = BUILDINGS_DATA[b.type];
      if (!def?.productionResource) continue;
      const amt = Math.floor(b.pendingAmount ?? 0);
      if (amt >= 600 && b.upgradeEndsAtMs === 0) {
        parts.push(`${b.id}:${b.gridX},${b.gridY}:${Math.floor(amt / 100)}`);
      }
    }
    const nextKey = parts.join('|');
    if (nextKey === this.bubbleRenderKey) return;
    this.bubbleRenderKey = nextKey;

    this.bubbleLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.bubbleTargets = [];

    for (const b of st.buildings) {
      const def = BUILDINGS_DATA[b.type];
      if (!def) continue;

      if (b.type === 'astral_altar' && relicReady) {
        const pt = gridToScreen(b.gridX + 1, b.gridY + 1);
        this.drawBubble(pt.x, pt.y - 126, 'relic', 'RELIK', 0xe879f9);
        this.bubbleTargets.push({ buildingId: b.id, kind: 'relic', screenX: pt.x, screenY: pt.y - 126, radius: 36 });
      }

      if (def.productionResource && (b.pendingAmount ?? 0) >= 600 && b.upgradeEndsAtMs === 0) {
        const pt = gridToScreen(b.gridX + 1, b.gridY + 1);
        const col = def.productionResource === 'gold' ? 0xfacc15 : 0x38bdf8;
        this.drawBubble(pt.x, pt.y - 108, def.productionResource, formatCompact(Math.floor(b.pendingAmount ?? 0)), col);
        this.bubbleTargets.push({
          buildingId: b.id,
          kind: def.productionResource,
          screenX: pt.x,
          screenY: pt.y - 108,
          radius: 36,
        });
      }
    }
  }

  private drawBubble(x: number, y: number, kind: 'gold' | 'aether' | 'relic', label: string, color: number) {
    const g = new Graphics();
    // Soft shadow under pointer bubble
    g.poly([x - 8, y + 20, x + 8, y + 20, x, y + 32]).fill(0xfff6df).stroke({ width: 2.2, color: 0x2b1b17 });
    g.circle(x, y, 25).fill(0xfff6df).stroke({ width: 2.6, color: 0x2b1b17 });
    g.circle(x, y, 19).fill(color).stroke({ width: 1.6, color: 0x2b1b17 });
    this.bubbleLayer.addChild(g);

    const t = new Text({
      text: label,
      style: new TextStyle({
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: kind === 'relic' ? 9.5 : 10.5,
        fontWeight: '800',
        fill: kind === 'gold' ? 0x2b1b17 : 0xfff6df,
      }),
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    this.bubbleLayer.addChild(t);
  }

  private updateHoverAndGhost() {
    this.hoverGraphics.clear();
    this.ghostGraphics.clear();
    if (this.battleActive) return;

    const st = useGameStore.getState();
    if (this.hoverGridX < 0 || this.hoverGridY < 0 || this.hoverGridX >= GRID_SIZE || this.hoverGridY >= GRID_SIZE) {
      return;
    }

    if (st.placementType || st.movingBuildingId) {
      const targetType = st.placementType ?? st.buildings.find((b) => b.id === st.movingBuildingId)?.type;
      if (!targetType) return;
      const def = BUILDINGS_DATA[targetType];
      const ok = st.canOccupy(this.hoverGridX, this.hoverGridY, def.footprintW, def.footprintH, st.movingBuildingId);
      const pN = gridToScreen(this.hoverGridX, this.hoverGridY);
      const pE = gridToScreen(this.hoverGridX + def.footprintW, this.hoverGridY);
      const pS = gridToScreen(this.hoverGridX + def.footprintW, this.hoverGridY + def.footprintH);
      const pW = gridToScreen(this.hoverGridX, this.hoverGridY + def.footprintH);
      this.ghostGraphics
        .poly([pN.x, pN.y, pE.x, pE.y, pS.x, pS.y, pW.x, pW.y])
        .fill({ color: ok ? 0x22c55e : 0xef4444, alpha: 0.38 })
        .stroke({ width: 3.5, color: ok ? 0x86efac : 0xfca5a5 });
    } else {
      const pN = gridToScreen(this.hoverGridX, this.hoverGridY);
      const pE = gridToScreen(this.hoverGridX + 1, this.hoverGridY);
      const pS = gridToScreen(this.hoverGridX + 1, this.hoverGridY + 1);
      const pW = gridToScreen(this.hoverGridX, this.hoverGridY + 1);
      this.hoverGraphics
        .poly([pN.x, pN.y, pE.x, pE.y, pS.x, pS.y, pW.x, pW.y])
        .stroke({ width: 2, color: 0xfff6df, alpha: 0.42 });
    }
  }

  private startBattle(waveNum: number) {
    const st = useGameStore.getState();
    const waveDef = WAVES_DATA.find((w) => w.wave === waveNum) ?? WAVES_DATA[0];
    this.battleActive = true;
    this.battleWave = waveDef.wave;
    this.battleEnemies = [];
    this.battlePendingSpawns = [];
    this.projectiles = [];
    this.battleDefeated = 0;
    this.battleSpawnTimer = 0.25;

    const heroMap = new Map(st.heroes.map((h) => [h.id, h]));
    this.battleBuildings = st.buildings
      .filter((b) => b.type !== 'pine_tree' && b.type !== 'lantern_statue')
      .map((b) => {
        const def = BUILDINGS_DATA[b.type];
        let damage = getBuildingDamage(def, b.level);
        let range = def.attackRange ?? 0;
        let cooldownMs = def.attackCooldownMs ?? 1200;
        let hp = getBuildingHp(def, b.level);
        let heroTemplateId: string | undefined;

        if (b.type === 'hero_pedestal' && b.assignedHeroId) {
          const hero = heroMap.get(b.assignedHeroId);
          const tpl = hero ? HERO_MAP[hero.templateId] : null;
          if (hero && tpl) {
            const hs = getHeroStats(tpl, hero.level);
            damage = hs.atk;
            range = tpl.attackRange;
            cooldownMs = tpl.attackCooldownMs;
            hp += hs.hp;
            heroTemplateId = tpl.id;
          }
        }
        return {
          id: b.id,
          type: b.type,
          gx: b.gridX + def.footprintW / 2,
          gy: b.gridY + def.footprintH / 2,
          fw: def.footprintW,
          fh: def.footprintH,
          hp,
          maxHp: hp,
          damage,
          range,
          cooldownMs,
          timerMs: Math.random() * 400,
          splashRadius: def.splashRadius ?? 0,
          projectileType: def.projectileType ?? 'arrow',
          heroTemplateId,
        };
      });

    for (const grp of waveDef.enemies) {
      for (let i = 0; i < grp.count; i++) {
        this.battlePendingSpawns.push({
          kind: grp.kind,
          hp: grp.hp,
          maxHp: grp.hp,
          atk: grp.atk,
          speed: grp.speed,
          color: Number.parseInt(grp.color.replace('#', ''), 16) || 0xdc2626,
        });
      }
    }
    this.battleTotalEnemies = this.battlePendingSpawns.length;
    this.centerOnCitadel();
    this.syncBattleHud();
  }

  private syncBattleHud() {
    const citadel = this.battleBuildings.find((b) => b.type === 'citadel');
    useGameStore
      .getState()
      .updateBattleHud(
        this.battleEnemies.length + this.battlePendingSpawns.length,
        this.battleTotalEnemies,
        citadel?.hp ?? 0,
        citadel?.maxHp ?? 2200,
      );
  }

  private stepBattle(dt: number) {
    if (!this.battleActive) return;

    // 1. Spawn enemies from the 4 outer gates
    if (this.battlePendingSpawns.length > 0) {
      this.battleSpawnTimer -= dt;
      if (this.battleSpawnTimer <= 0) {
        this.battleSpawnTimer = 0.62;
        const spec = this.battlePendingSpawns.shift()!;
        const gates: Array<[number, number]> = [
          [19.5, 5],
          [19.5, 34],
          [5, 19.5],
          [34, 19.5],
        ];
        const gate = gates[Math.floor(Math.random() * gates.length)];
        this.battleEnemies.push({
          id: `en_${Date.now()}_${Math.random()}`,
          ...spec,
          gx: gate[0] + (Math.random() - 0.5) * 1.4,
          gy: gate[1] + (Math.random() - 0.5) * 1.4,
          atkCooldown: 0,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // 2. Defenses & heroes auto-target nearest enemy
    const dtMs = dt * 1000;
    for (const bb of this.battleBuildings) {
      if (bb.hp <= 0 || bb.damage <= 0) continue;
      bb.timerMs -= dtMs;
      if (bb.timerMs > 0) continue;

      let nearest: BattleEnemy | null = null;
      let bestDist = bb.range;
      for (const e of this.battleEnemies) {
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.gx - bb.gx, e.gy - bb.gy);
        if (d <= bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (nearest) {
        bb.timerMs = bb.cooldownMs;
        const from = gridToScreen(bb.gx, bb.gy);
        const to = gridToScreen(nearest.gx, nearest.gy);
        const isHero = Boolean(bb.heroTemplateId);
        const color = isHero ? 0x38bdf8 : bb.projectileType === 'cannon' ? 0xf97316 : 0xfef08a;
        this.projectiles.push({
          x: from.x,
          y: from.y - (isHero ? 56 : 92),
          tx: to.x,
          ty: to.y - 16,
          targetEnemyId: nearest.id,
          speed: bb.projectileType === 'cannon' ? 340 : 520,
          damage: bb.damage,
          color,
          splashRadius: bb.splashRadius,
          kind: isHero ? 'bolt' : bb.projectileType,
        });
        if (bb.projectileType === 'cannon') {
          soundEngine.playCannon();
        } else if (Math.random() < 0.35) {
          soundEngine.playArrow();
        }
      }
    }

    // 3. Projectiles hit targets
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const target = this.battleEnemies.find((e) => e.id === p.targetEnemyId && e.hp > 0);
      if (target) {
        const tp = gridToScreen(target.gx, target.gy);
        p.tx = tp.x;
        p.ty = tp.y - 16;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      if (dist <= step + 8) {
        if (p.splashRadius > 0 && target) {
          for (const e of this.battleEnemies) {
            if (e.hp > 0 && Math.hypot(e.gx - target.gx, e.gy - target.gy) <= p.splashRadius) {
              e.hp -= p.damage;
            }
          }
          this.shakeTime = 0.14;
          this.shakeMag = 4.5;
          this.spawnBurst(p.tx, p.ty, 0xf97316, 12);
        } else if (target) {
          target.hp -= p.damage;
          this.spawnBurst(p.tx, p.ty, p.color, 5);
        }
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }

    // 4. Enemies march toward Citadel / nearest living building
    const aliveBuildings = this.battleBuildings.filter((b) => b.hp > 0 && b.type !== 'wall');
    const citadel = this.battleBuildings.find((b) => b.type === 'citadel');

    for (let i = this.battleEnemies.length - 1; i >= 0; i--) {
      const e = this.battleEnemies[i];
      if (e.hp <= 0) {
        const ep = gridToScreen(e.gx, e.gy);
        this.spawnBurst(ep.x, ep.y - 12, 0xfde047, 8);
        this.battleDefeated += 1;
        this.battleEnemies.splice(i, 1);
        continue;
      }
      e.phase += dt * 10;
      e.atkCooldown -= dt;

      let goal = citadel;
      let minDist = Infinity;
      for (const b of aliveBuildings) {
        const d = Math.hypot(b.gx - e.gx, b.gy - e.gy);
        if (d < minDist) {
          minDist = d;
          goal = b;
        }
      }
      if (!goal) continue;
      const atkRange = e.kind === 'archer' ? 3.2 : 1.5;
      if (minDist <= atkRange) {
        if (e.atkCooldown <= 0) {
          e.atkCooldown = 1.05;
          goal.hp -= e.atk;
          const gp = gridToScreen(goal.gx, goal.gy);
          this.spawnBurst(gp.x, gp.y - 20, 0xef4444, 4);
        }
      } else {
        const dx = goal.gx - e.gx;
        const dy = goal.gy - e.gy;
        const len = Math.max(0.01, Math.hypot(dx, dy));
        e.gx += (dx / len) * e.speed * dt;
        e.gy += (dy / len) * e.speed * dt;
      }
    }

    // 5. Render battle visuals
    this.battleGraphics.clear();
    // Draw damaged building HP bars
    for (const bb of this.battleBuildings) {
      if (bb.hp >= bb.maxHp || bb.hp <= 0) continue;
      const pt = gridToScreen(bb.gx, bb.gy);
      const pct = Math.max(0, bb.hp / bb.maxHp);
      this.battleGraphics.roundRect(pt.x - 28, pt.y - 98, 56, 8, 3).fill(0x2b1b17);
      this.battleGraphics.roundRect(pt.x - 26, pt.y - 96, 52 * pct, 4, 2).fill(pct > 0.45 ? 0x22c55e : 0xef4444);
    }

    // Draw enemies sorted by depth
    const sortedEnemies = [...this.battleEnemies].sort((a, b) => a.gx + a.gy - (b.gx + b.gy));
    for (const e of sortedEnemies) {
      const pt = gridToScreen(e.gx, e.gy);
      const hop = Math.abs(Math.sin(e.phase)) * 6;
      const rad = e.kind === 'brute' ? 16 : e.kind === 'archer' ? 11 : 12;
      this.battleGraphics.ellipse(pt.x + 4, pt.y + 4, rad * 0.95, rad * 0.5).fill({ color: 0x143024, alpha: 0.38 });
      this.battleGraphics.circle(pt.x, pt.y - 12 - hop, rad).fill(e.color).stroke({ width: 2.2, color: 0x2b1b17 });
      this.battleGraphics.circle(pt.x - 3, pt.y - 15 - hop, rad * 0.32).fill(0xfef2f2);
      const pct = Math.max(0, e.hp / e.maxHp);
      this.battleGraphics.rect(pt.x - 14, pt.y - 34 - hop, 28, 5).fill(0x2b1b17);
      this.battleGraphics.rect(pt.x - 13, pt.y - 33 - hop, 26 * pct, 3).fill(0xef4444);
    }

    // Draw projectiles
    for (const p of this.projectiles) {
      const rad = p.kind === 'cannon' ? 8 : p.kind === 'bolt' ? 6 : 4;
      this.battleGraphics.circle(p.x, p.y, rad).fill(p.color).stroke({ width: 1.6, color: 0x2b1b17 });
    }

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum > 0.15) {
      this.hudSyncAccum = 0;
      this.syncBattleHud();
    }

    // Check end conditions
    const waveDef = WAVES_DATA.find((w) => w.wave === this.battleWave) ?? WAVES_DATA[0];
    if (citadel && citadel.hp <= 0) {
      this.battleActive = false;
      this.battleGraphics.clear();
      useGameStore.getState().finishWaveBattle({
        wave: this.battleWave,
        won: false,
        enemiesDefeated: this.battleDefeated,
        enemiesTotal: this.battleTotalEnemies,
        citadelHpPct: 0,
        rewards: { gold: 0, aether: 0, astralShards: 0, valor: 0 },
      });
    } else if (this.battlePendingSpawns.length === 0 && this.battleEnemies.length === 0) {
      this.battleActive = false;
      this.battleGraphics.clear();
      const pct = citadel ? Math.round((Math.max(0, citadel.hp) / citadel.maxHp) * 100) : 100;
      useGameStore.getState().finishWaveBattle({
        wave: this.battleWave,
        won: true,
        enemiesDefeated: this.battleTotalEnemies,
        enemiesTotal: this.battleTotalEnemies,
        citadelHpPct: pct,
        rewards: waveDef.rewards,
      });
    }
  }

  private stepFx(dt: number) {
    // Floating texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life += dt;
      f.text.x += f.vx * dt;
      f.text.y += f.vy * dt;
      f.text.alpha = Math.max(0, 1 - f.life / f.maxLife);
      if (f.life >= f.maxLife) {
        this.fxLayer.removeChild(f.text);
        f.text.destroy();
        this.floatingTexts.splice(i, 1);
      }
    }

    // Particles rendered directly on a reusable graphics node
    if (!this.particleGfx) {
      this.particleGfx = new Graphics();
      this.fxLayer.addChild(this.particleGfx);
    }
    this.particleGfx.clear();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * dt;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      this.particleGfx.circle(p.x, p.y, p.radius * alpha).fill({ color: p.color, alpha });
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }
  }

  private particleGfx: Graphics | null = null;

  private updateUpgradeBars() {
    const st = useGameStore.getState();
    const now = Date.now();
    for (const b of st.buildings) {
      if (b.upgradeEndsAtMs <= now) continue;
      const entry = this.buildingSprites.get(b.id);
      if (!entry || !entry.progressFg || !entry.timerText) continue;
      const def = BUILDINGS_DATA[b.type];
      const rem = b.upgradeEndsAtMs - now;
      const estTotal = Math.max(rem, def.upgradeTimeSec * 1000);
      const pct = Math.max(0.06, Math.min(1, 1 - rem / estTotal));
      const c = gridToScreen(def.footprintW / 2, def.footprintH / 2);
      entry.progressFg.clear();
      entry.progressFg.roundRect(c.x - 40, c.y - 104, 80 * pct, 10, 4).fill(0x4ade80);
      entry.timerText.text = formatCountdown(rem);
    }
  }

  private update = (ticker: { deltaMS: number }) => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, ticker.deltaMS / 1000);
    this.elapsedSec += dt;

    const st = useGameStore.getState();

    // Handle external commands from HUD buttons
    if (st.cameraZoomCmd.seq !== this.lastZoomSeq) {
      this.lastZoomSeq = st.cameraZoomCmd.seq;
      this.zoom = Math.max(0.36, Math.min(1.45, this.zoom + st.cameraZoomCmd.delta));
      this.applyCamera();
    }
    if (st.cameraCenterCmd.seq !== this.lastCenterSeq) {
      this.lastCenterSeq = st.cameraCenterCmd.seq;
      this.centerOnCitadel();
    }
    if (st.battleStartCmd.seq !== this.lastBattleSeq) {
      this.lastBattleSeq = st.battleStartCmd.seq;
      this.startBattle(st.battleStartCmd.wave);
    }

    // Periodic offline/epoch timer tick (~1 Hz)
    this.epochTickAccum += dt;
    if (this.epochTickAccum >= 1) {
      this.epochTickAccum = 0;
      st.tickEpochTimers();
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      this.applyCamera();
    }

    this.syncBuildings();
    this.updateAmbientAnimations(dt);
    this.updateUpgradeBars();
    this.updateBubbles();
    this.updateHoverAndGhost();
    this.stepBattle(dt);
    this.stepFx(dt);
  };

  private updateAmbientAnimations(dt: number) {
    // Subtle breathing + bobbing on stationed heroes (flipX preserved for future Patrol AI)
    for (const hf of this.heroFigures) {
      if (hf.sprite.destroyed) continue;
      const breath = Math.sin(this.elapsedSec * 2.8 + hf.phase);
      hf.sprite.scale.set(hf.baseScale * hf.flipX, hf.baseScale * (1 + breath * 0.028));
      hf.sprite.y = hf.baseY + Math.sin(this.elapsedSec * 2.1 + hf.phase) * 1.4;
    }

    // Brief tactile scale pop when a building is placed or selected
    this.popTimers.forEach((rem, id) => {
      const next = rem - dt;
      const item = this.buildingSprites.get(id);
      if (!item || item.sprite.destroyed || next <= 0) {
        if (item && !item.sprite.destroyed) {
          item.sprite.scale.set(item.baseScale);
        }
        this.popTimers.delete(id);
        return;
      }
      this.popTimers.set(id, next);
      const t = next / 0.22;
      const pop = 1 + Math.sin(t * Math.PI) * 0.08;
      item.sprite.scale.set(item.baseScale * pop);
    });
  }

  public destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribeAssets?.();
    this.unsubscribeAssets = null;
    this.cleanupFns.forEach((fn) => fn());
    this.cleanupFns = [];
    this.heroFigures = [];
    this.popTimers.clear();
    this.app.ticker?.remove(this.update, this);
    if (this.app.canvas?.parentElement) {
      this.app.canvas.parentElement.removeChild(this.app.canvas);
    }
    this.app.destroy(true, { children: true });
  }
}

export { HALF_TILE_W, HALF_TILE_H };
