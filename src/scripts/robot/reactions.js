// The Hito 3 controller owns all joints. This layer only chooses a gesture
// and its priority. User commands take precedence over section suggestions.
const cues = {
  tap: ["curious", 4, 1.8],
  projects: ["curious", 1, 1.8],
  experience: ["listening", 1, 1.9],
  project: ["listening", 3, 1.4],
  welcome: ["welcome", 3, 3.16],
  chat: ["happy", 4, 2],
  mic: ["listening", 4, 4.2],
  explore: ["curious", 4, 1.8],
  typing: ["curious", 4, 1.8],
  attention: ["listening", 4, 0.5],
  thinking: ["thinking", 4, 2.1],
  reply: ["idle", 4, 2.2],
  speaking: ["idle", 4, 8.5],
  goodbye: ["grateful", 4, 2],
  resume: ["grateful", 4, 2],
  contact: ["excited", 4, 2.5],
};

export function reactions(robot, root, wake) {
  let current = null;
  const lastSection = new Map();
  let pending = null;
  function cancel() {
    current = null;
    pending = null;
    robot.reset();
    delete root.dataset.cue;
    wake();
  }
  function play(name, aim) {
    const [state, priority, duration] = cues[name];
    if (robot.reduced && priority < 4) return;
    if (priority === 1) {
      if (robot.time - (lastSection.get(name) ?? -Infinity) < 15) return;
      if (current || robot.state === "tap") {
        if (current?.name === "welcome") pending = name;
        return;
      }
      lastSection.set(name, robot.time);
    }
    if (current && priority < current.priority) return;
    pending = null;
    if (name === "welcome") robot.welcome();
    else robot.playEmotion(state);
    // Voice transitions cancel the cue on real capture, synthesis and playback events.
    const live =
      root.dataset.panel === "voice" &&
      ["mic", "thinking", "speaking"].includes(name);
    current = {
      name,
      priority,
      until: live ? Infinity : robot.time + duration,
      aim,
    };
    root.dataset.cue = name;
    wake();
  }
  function update(dt) {
    const pose = robot.update(dt);
    if (current && robot.time >= current.until) {
      const next = pending;
      current = pending = null;
      if (robot.state !== "idle") robot.setState("idle");
      delete root.dataset.cue;
      wake();
      if (next) play(next);
      if (robot.reduced) return robot.update(0);
    }
    if (
      (current?.name === "reply" || current?.name === "speaking") &&
      !robot.reduced
    ) {
      const pulse = 0.5 - 0.5 * Math.cos(robot.age * 12);
      return {
        ...pose,
        light: pose.light * (1 + 0.42 * pulse),
        inner: pose.inner * (1 + 0.24 * pulse),
      };
    }
    if (current?.aim && !robot.reduced) {
      const w = Math.min(
        1,
        robot.age * 4,
        Math.max(0, (current.until - robot.time) * 3),
      );
      return {
        ...pose,
        yaw: current.aim.x * 8 * w,
        pitch: current.aim.y * 8 * w,
        turn: current.aim.x * 9 * w,
        tilt: pose.tilt - current.aim.y * 4 * w,
      };
    }
    return pose;
  }
  return { play, update, cancel };
}
