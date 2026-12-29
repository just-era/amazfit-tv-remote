import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, deleteWidget, widget, align, prop } from '@zos/ui'
import { getDeviceInfo } from '@zos/device'
import { Vibrator, VIBRATOR_SCENE_SHORT_MIDDLE } from '@zos/sensor'
import { setPageBrightTime, resetPageBrightTime } from '@zos/display'
import { onDigitalCrown, offDigitalCrown } from '@zos/interaction'

Page(
  BasePage({
    state: {
      w: 480,
      h: 480,
      tab: 'dpad', // 'dpad' | 'media'
      widgets: [],
      statusText: 'MENGHUBUNGKAN...',
      connected: false,
      bridgeOk: false,
      pollTimer: null,
      vibrator: null,
      vibTimer: null,
      statusWidget: null,
      lastCrownTs: 0
    },

    onInit() {
      const info = getDeviceInfo()
      this.state.w = info.width || 480
      this.state.h = info.height || 480
    },

    build() {
      try {
        setPageBrightTime({ brightTime: 60000 })
      } catch (e) {}
      this.render()
      this.fetchStatus()
      this.state.pollTimer = setInterval(() => this.fetchStatus(), 4000)
      try {
        onDigitalCrown({
          callback: (_key, degree) => {
            const now = Date.now()
            if (now - this.state.lastCrownTs < 220) return
            this.state.lastCrownTs = now
            if (degree > 0) this.sendKey('VOL_UP')
            else if (degree < 0) this.sendKey('VOL_DOWN')
          }
        })
      } catch (e) {}
    },

    onDestroy() {
      if (this.state.pollTimer) {
        clearInterval(this.state.pollTimer)
        this.state.pollTimer = null
      }
      try {
        offDigitalCrown()
      } catch (e) {}
      try {
        if (this.state.vibTimer) clearTimeout(this.state.vibTimer)
        if (this.state.vibrator) this.state.vibrator.stop()
      } catch (e) {}
      try {
        resetPageBrightTime()
      } catch (e) {}
    },

    buzz(ms = 65) {
      try {
        if (!this.state.vibrator) this.state.vibrator = new Vibrator()
        if (this.state.vibTimer) {
          clearTimeout(this.state.vibTimer)
          this.state.vibTimer = null
        }
        this.state.vibrator.stop()
        this.state.vibrator.setMode(VIBRATOR_SCENE_SHORT_MIDDLE)
        this.state.vibrator.start()
        this.state.vibTimer = setTimeout(() => {
          try {
            if (this.state.vibrator) this.state.vibrator.stop()
          } catch (e) {}
          this.state.vibTimer = null
        }, ms)
      } catch (e) {}
    },

    fetchStatus() {
      this.request({ method: 'GET_STATUS' })
        .then((res) => {
          if (!res) return
          const bridgeOk = !!res.bridgeOk
          const connected = !!res.connected
          const label = connected
            ? (res.tvName || 'TV TERHUBUNG').slice(0, 16)
            : bridgeOk
              ? 'PILIH TV DI HP'
              : 'BUKA APK DI HP'
          this.state.bridgeOk = bridgeOk
          this.state.connected = connected
          this.state.statusText = label
          this.updateStatusLabel()
        })
        .catch(() => {
          this.state.connected = false
          this.state.statusText = 'BUKA APK DI HP'
          this.updateStatusLabel()
        })
    },

    sendKey(code) {
      this.buzz(code === 'POWER' ? 120 : 60)
      this.request({ method: 'SEND_KEY', params: { code } })
        .then((res) => {
          if (res && res.ok) {
            this.state.connected = true
            if (res.tvName) this.state.statusText = res.tvName.slice(0, 16)
          } else if (res && res.error) {
            this.state.statusText = String(res.error).slice(0, 18)
          }
          this.updateStatusLabel()
        })
        .catch(() => {
          this.state.statusText = 'GAGAL KIRIM'
          this.updateStatusLabel()
        })
    },

    updateStatusLabel() {
      if (!this.state.statusWidget) return
      try {
        this.state.statusWidget.setProperty(prop.MORE, {
          text: this.state.statusText,
          color: this.state.connected ? 0x00e5ff : 0xffcc44
        })
      } catch (e) {}
    },

    clearWidgets() {
      for (const w of this.state.widgets) {
        try {
          deleteWidget(w)
        } catch (e) {}
      }
      this.state.widgets = []
      this.state.statusWidget = null
    },

    add(type, cfg) {
      const w = createWidget(type, cfg)
      this.state.widgets.push(w)
      return w
    },

    render() {
      this.clearWidgets()
      const { w, h, tab } = this.state
      const cx = Math.floor(w / 2)

      // Pure AMOLED black background
      this.add(widget.FILL_RECT, { x: 0, y: 0, w, h, color: 0x000000 })

      // Top Status Text
      const stW = Math.floor(w * 0.62)
      this.state.statusWidget = this.add(widget.TEXT, {
        x: cx - Math.floor(stW / 2),
        y: Math.floor(h * 0.05),
        w: stW,
        h: 30,
        text: this.state.statusText,
        text_size: 19,
        color: this.state.connected ? 0x00e5ff : 0xffcc44,
        align_h: align.CENTER_H,
        align_v: align.CENTER_V
      })

      // Top Controls Row: POWER (Left) + MODE SWITCH (Right)
      const topRowY = Math.floor(h * 0.13)
      const pillW = Math.floor(w * 0.30)
      const gap = 14
      this.add(widget.BUTTON, {
        x: cx - pillW - Math.floor(gap / 2),
        y: topRowY,
        w: pillW,
        h: 44,
        radius: 22,
        normal_color: 0x5c1118,
        press_color: 0xb81d2b,
        color: 0xff6b7a,
        text_size: 20,
        text: 'POWER',
        click_func: () => this.sendKey('POWER')
      })

      this.add(widget.BUTTON, {
        x: cx + Math.floor(gap / 2),
        y: topRowY,
        w: pillW,
        h: 44,
        radius: 22,
        normal_color: 0x102a3d,
        press_color: 0x1c4a6b,
        color: 0x00e5ff,
        text_size: 19,
        text: tab === 'dpad' ? 'VOL / CH' : 'D-PAD',
        click_func: () => {
          this.buzz(50)
          this.state.tab = tab === 'dpad' ? 'media' : 'dpad'
          this.render()
        }
      })

      if (tab === 'dpad') {
        this.renderDpad(w, h, cx)
      } else {
        this.renderMedia(w, h, cx)
      }
    },

    renderDpad(w, h, cx) {
      const cy = Math.floor(h * 0.51)
      const okR = 46
      const armW = 74
      const armH = 62
      const offset = 84

      // UP
      this.add(widget.BUTTON, {
        x: cx - Math.floor(armW / 2),
        y: cy - offset - Math.floor(armH / 2),
        w: armW,
        h: armH,
        radius: 24,
        normal_color: 0x132030,
        press_color: 0x008fb3,
        color: 0xffffff,
        text_size: 30,
        text: '▲',
        click_func: () => this.sendKey('UP')
      })

      // DOWN
      this.add(widget.BUTTON, {
        x: cx - Math.floor(armW / 2),
        y: cy + offset - Math.floor(armH / 2),
        w: armW,
        h: armH,
        radius: 24,
        normal_color: 0x132030,
        press_color: 0x008fb3,
        color: 0xffffff,
        text_size: 30,
        text: '▼',
        click_func: () => this.sendKey('DOWN')
      })

      // LEFT
      this.add(widget.BUTTON, {
        x: cx - offset - Math.floor(armH / 2) - 6,
        y: cy - Math.floor(armW / 2),
        w: armH,
        h: armW,
        radius: 24,
        normal_color: 0x132030,
        press_color: 0x008fb3,
        color: 0xffffff,
        text_size: 30,
        text: '◀',
        click_func: () => this.sendKey('LEFT')
      })

      // RIGHT
      this.add(widget.BUTTON, {
        x: cx + offset - Math.floor(armH / 2) + 6,
        y: cy - Math.floor(armW / 2),
        w: armH,
        h: armW,
        radius: 24,
        normal_color: 0x132030,
        press_color: 0x008fb3,
        color: 0xffffff,
        text_size: 30,
        text: '▶',
        click_func: () => this.sendKey('RIGHT')
      })

      // CENTER OK
      this.add(widget.BUTTON, {
        x: cx - okR,
        y: cy - okR,
        w: okR * 2,
        h: okR * 2,
        radius: okR,
        normal_color: 0x00c8ff,
        press_color: 0x008ab3,
        color: 0x041320,
        text_size: 28,
        text: 'OK',
        click_func: () => this.sendKey('OK')
      })

      // Bottom Row: BACK + HOME
      const botY = Math.floor(h * 0.79)
      const botW = Math.floor(w * 0.30)
      const gap = 16
      this.add(widget.BUTTON, {
        x: cx - botW - Math.floor(gap / 2),
        y: botY,
        w: botW,
        h: 48,
        radius: 24,
        normal_color: 0x182534,
        press_color: 0x2a4059,
        color: 0xd0e8ff,
        text_size: 20,
        text: 'BACK',
        click_func: () => this.sendKey('BACK')
      })

      this.add(widget.BUTTON, {
        x: cx + Math.floor(gap / 2),
        y: botY,
        w: botW,
        h: 48,
        radius: 24,
        normal_color: 0x182534,
        press_color: 0x2a4059,
        color: 0xd0e8ff,
        text_size: 20,
        text: 'HOME',
        click_func: () => this.sendKey('HOME')
      })
    },

    renderMedia(w, h, cx) {
      const colW = Math.floor(w * 0.25)
      const midW = Math.floor(w * 0.24)
      const row1Y = Math.floor(h * 0.29)
      const row2Y = Math.floor(h * 0.50)
      const btnH = 74

      // Left column: VOL + / VOL -
      const leftX = cx - Math.floor(midW / 2) - colW - 10
      const rightX = cx + Math.floor(midW / 2) + 10

      this.add(widget.BUTTON, {
        x: leftX,
        y: row1Y,
        w: colW,
        h: btnH,
        radius: 24,
        normal_color: 0x103044,
        press_color: 0x0099cc,
        color: 0x00e5ff,
        text_size: 24,
        text: 'VOL +',
        click_func: () => this.sendKey('VOL_UP')
      })

      this.add(widget.BUTTON, {
        x: leftX,
        y: row2Y,
        w: colW,
        h: btnH,
        radius: 24,
        normal_color: 0x103044,
        press_color: 0x0099cc,
        color: 0x00e5ff,
        text_size: 24,
        text: 'VOL -',
        click_func: () => this.sendKey('VOL_DOWN')
      })

      // Center column: MUTE + PLAY/PAUSE
      this.add(widget.BUTTON, {
        x: cx - Math.floor(midW / 2),
        y: row1Y,
        w: midW,
        h: btnH,
        radius: 24,
        normal_color: 0x2b1d28,
        press_color: 0x6e2a4a,
        color: 0xff88aa,
        text_size: 20,
        text: 'MUTE',
        click_func: () => this.sendKey('MUTE')
      })

      this.add(widget.BUTTON, {
        x: cx - Math.floor(midW / 2),
        y: row2Y,
        w: midW,
        h: btnH,
        radius: 24,
        normal_color: 0x00c8ff,
        press_color: 0x008ab3,
        color: 0x041320,
        text_size: 22,
        text: 'PLAY',
        click_func: () => this.sendKey('PLAY_PAUSE')
      })

      // Right column: CH + / CH -
      this.add(widget.BUTTON, {
        x: rightX,
        y: row1Y,
        w: colW,
        h: btnH,
        radius: 24,
        normal_color: 0x182534,
        press_color: 0x2d4866,
        color: 0xffffff,
        text_size: 24,
        text: 'CH +',
        click_func: () => this.sendKey('CH_UP')
      })

      this.add(widget.BUTTON, {
        x: rightX,
        y: row2Y,
        w: colW,
        h: btnH,
        radius: 24,
        normal_color: 0x182534,
        press_color: 0x2d4866,
        color: 0xffffff,
        text_size: 24,
        text: 'CH -',
        click_func: () => this.sendKey('CH_DOWN')
      })

      // Bottom Row: PREV + NEXT
      const botY = Math.floor(h * 0.76)
      const botW = Math.floor(w * 0.28)
      const gap = 16
      this.add(widget.BUTTON, {
        x: cx - botW - Math.floor(gap / 2),
        y: botY,
        w: botW,
        h: 48,
        radius: 24,
        normal_color: 0x162230,
        press_color: 0x273e57,
        color: 0xd0e8ff,
        text_size: 20,
        text: '⏮ PREV',
        click_func: () => this.sendKey('PREV')
      })

      this.add(widget.BUTTON, {
        x: cx + Math.floor(gap / 2),
        y: botY,
        w: botW,
        h: 48,
        radius: 24,
        normal_color: 0x162230,
        press_color: 0x273e57,
        color: 0xd0e8ff,
        text_size: 20,
        text: 'NEXT ⏭',
        click_func: () => this.sendKey('NEXT')
      })
    }
  })
)
