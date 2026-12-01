/* ==========================================================================
   container.js — Shipping Container Models, Physics Bodies & Canvas Rendering
   ========================================================================== */
(function (global) {
  'use strict';

  const CONTAINER_PALETTES = {
    green: {
      name: 'Green Eco-Light',
      classLabel: 'LIGHT',
      fill: '#2fa84f',
      dark: '#1b6e31',
      light: '#65d682',
      stripe: '#e8f9ed'
    },
    blue: {
      name: 'Blue Standard',
      classLabel: 'STANDARD',
      fill: '#1e88e5',
      dark: '#0f4f8c',
      light: '#64b5f6',
      stripe: '#e3f2fd'
    },
    yellow: {
      name: 'Yellow Bulk',
      classLabel: 'BULK',
      fill: '#f4a900',
      dark: '#a66d00',
      light: '#ffd15c',
      stripe: '#fff8e1'
    },
    orange: {
      name: 'Orange Industrial',
      classLabel: 'INDUSTRIAL',
      fill: '#f46b0a',
      dark: '#9e4100',
      light: '#ff9d4d',
      stripe: '#fff0e5'
    },
    red: {
      name: 'Red Heavy Freight',
      classLabel: 'HEAVY',
      fill: '#dc2f3c',
      dark: '#88151e',
      light: '#ff6b76',
      stripe: '#ffe8ea'
    }
  };

  const CONTAINER_SIZES = {
    small: { width: 68, height: 40, label: '20ft Small' },
    medium: { width: 88, height: 44, label: '30ft Medium' },
    large: { width: 108, height: 48, label: '40ft Large' }
  };

  class CargoContainer {
    constructor(id, spec, x, y, massVariance = 1.0) {
      this.id = id;
      this.color = spec.color;
      this.size = spec.size;
      this.palette = CONTAINER_PALETTES[spec.color] || CONTAINER_PALETTES.blue;
      this.dims = CONTAINER_SIZES[spec.size] || CONTAINER_SIZES.medium;

      this.width = this.dims.width;
      this.height = this.dims.height;
      // Actual mass in metric tons
      this.mass = Math.round(spec.mass * massVariance);

      // Physics mass scaled for smooth Matter.js stacking
      this.physicsMass = Math.max(1.8, this.mass * 0.25);

      this.state = 'dock'; // 'dock' | 'dragging' | 'loaded' | 'fallen'
      this.isSelected = false;
      this.isHovered = false;
      this.code = `CS-${100 + id}`;

      const { Bodies, Body } = global.Matter;
      this.body = Bodies.rectangle(x, y, this.width, this.height, {
        label: `container_${id}`,
        friction: 0.88,
        frictionStatic: 1.25,
        frictionAir: 0.015,
        restitution: 0.03,
        slop: 0.015,
        chamfer: { radius: 2 },
        collisionFilter: {
          category: 0x0002,
          mask: 0x0001 | 0x0002 | 0x0004
        }
      });

      Body.setMass(this.body, this.physicsMass);
      this.body.containerRef = this;
    }

    draw(ctx, showBadge = true) {
      const pos = this.body.position;
      const angle = this.body.angle;
      const w = this.width;
      const h = this.height;
      const hw = w / 2;
      const hh = h / 2;
      const p = this.palette;

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(angle);

      // Shadow / Selection aura
      if (this.state === 'dragging') {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 8;
      } else if (this.isSelected || this.isHovered) {
        ctx.shadowColor = 'rgba(255, 183, 3, 0.75)';
        ctx.shadowBlur = 14;
      }

      // Main container body
      ctx.fillStyle = p.fill;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, w, h, 3);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      // Top specular highlight strip
      ctx.fillStyle = p.light;
      ctx.fillRect(-hw + 2, -hh + 1.5, w - 4, 4);

      // Bottom recessed shadow strip
      ctx.fillStyle = p.dark;
      ctx.fillRect(-hw + 2, hh - 5, w - 4, 3.5);

      // Vertical corrugation ribs
      const ribCount = Math.floor((w - 16) / 10);
      const startX = -hw + 10;
      const step = (w - 20) / Math.max(1, ribCount);
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = 2;
      for (let i = 0; i <= ribCount; i++) {
        const rx = startX + i * step;
        ctx.beginPath();
        ctx.moveTo(rx, -hh + 6);
        ctx.lineTo(rx, hh - 6);
        ctx.stroke();
      }

      // Corner castings
      ctx.fillStyle = '#d7e3ee';
      const cSize = 5;
      ctx.fillRect(-hw, -hh, cSize, cSize);
      ctx.fillRect(hw - cSize, -hh, cSize, cSize);
      ctx.fillRect(-hw, hh - cSize, cSize, cSize);
      ctx.fillRect(hw - cSize, hh - cSize, cSize, cSize);

      // Heavy / Hazard stripes on >= 28t containers
      if (this.mass >= 28) {
        ctx.fillStyle = '#ffb703';
        ctx.fillRect(-hw + 3, -hh + 6, 4, h - 12);
        ctx.fillRect(hw - 7, -hh + 6, 4, h - 12);
      }

      // Center weight placard
      const badgeW = 42;
      const badgeH = 18;
      ctx.fillStyle = 'rgba(6, 20, 38, 0.86)';
      ctx.beginPath();
      ctx.roundRect(-badgeW / 2, -badgeH / 2, badgeW, badgeH, 4);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${this.mass}t`, 0, 0.5);

      // Outer border
      ctx.strokeStyle = this.isSelected
        ? '#ffd166'
        : this.isHovered
          ? '#ffffff'
          : 'rgba(10, 22, 40, 0.72)';
      ctx.lineWidth = this.isSelected || this.isHovered ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, w, h, 3);
      ctx.stroke();

      ctx.restore();

      // Floating callout above hovered/selected container
      if (showBadge && (this.isSelected || this.isHovered || this.state === 'dragging')) {
        ctx.save();
        const tagY = pos.y - hh - 20;
        const text = `${this.palette.classLabel} • ${this.mass}t`;
        ctx.font = 'bold 12px "Segoe UI", sans-serif';
        const tw = ctx.measureText(text).width + 18;
        ctx.fillStyle = 'rgba(6, 22, 44, 0.92)';
        ctx.strokeStyle = '#ffb703';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(pos.x - tw / 2, tagY - 12, tw, 22, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, pos.x, tagY - 1);
        ctx.restore();
      }
    }
  }

  global.CargoGame = global.CargoGame || {};
  global.CargoGame.CONTAINER_PALETTES = CONTAINER_PALETTES;
  global.CargoGame.CONTAINER_SIZES = CONTAINER_SIZES;
  global.CargoGame.CargoContainer = CargoContainer;
})(window);
