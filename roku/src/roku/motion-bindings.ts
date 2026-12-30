import { setProp } from '@roku-sdk/solid';
import type { MotionAction, MotionFeedback, MotionKey } from './compositor-animation';

const fields = {
  x: { state: 'onXState', request: 'xRequest' },
  y: { state: 'onYState', request: 'yRequest' },
  alpha: { state: 'onAlphaState', request: 'alphaRequest' },
};
type Command = { serial: number; action: MotionAction; to: number; duration: number; easing: string };
type Reply = (state: MotionFeedback) => void;

export class MotionBindings {
  private observed = new Set<MotionKey>();
  private pending = new Map<MotionKey, { command: Command; reply: Reply }>();

  constructor(private holder: { dom: any; destroyed: boolean }) {}

  send(key: MotionKey, command: Command, reply: Reply) {
    if (!this.observed.has(key)) {
      setProp(this.holder.dom, fields[key].state, (feedback: MotionFeedback) => {
        const run = this.pending.get(key);
        if (!run || this.holder.destroyed || feedback.serial !== run.command.serial) return;
        if (feedback.state !== 'stopped' && !(feedback.state === 'paused' && run.command.action === 'pause')) return;
        this.pending.delete(key);
        run.reply(feedback);
      });
      this.observed.add(key);
    }
    // Destruction resolves outstanding axes in command order, including retargets.
    this.pending.delete(key);
    this.pending.set(key, { command, reply });
    setProp(this.holder.dom, fields[key].request, command);
  }

  stop(key: MotionKey) {
    this.pending.delete(key);
    if (!this.holder.destroyed) setProp(this.holder.dom, fields[key].request, { serial: -1, action: 'stop' });
  }

  destroy() {
    const runs = Array.from(this.pending.values());
    this.pending.clear();
    for (const { command, reply } of runs) {
      try { reply({ serial: command.serial, state: 'stopped', value: command.to }); } catch {}
    }
  }
}
