import { beforeEach, describe, expect, it } from "vitest";
import { ASSEMBLE_S, LEAVE_S } from "./assembly";
import { duck, rocket } from "./fixtures";
import { chalkWords, modelState, resetModel, show, stand, stopThinking, subscribeModel, think, tickModel } from "./model";
import type { Recipe } from "./recipe";

beforeEach(() => resetModel());

describe("the model on the plinth", () => {
  it("starts empty", () => {
    expect(modelState()).toMatchObject({ phase: "empty", words: "", name: "", source: null, recipe: null, cells: [] });
  });

  it("goes empty → thinking → assembling → standing, by the clock tickModel is given", () => {
    tickModel(10);
    think("a yellow duck");
    expect(modelState()).toMatchObject({ phase: "thinking", words: "a yellow duck", recipe: null });
    show(duck, "ai", "a yellow duck");
    expect(modelState()).toMatchObject({ phase: "assembling", since: 10, name: "duck", source: "ai", recipe: duck });
    expect(modelState().cells).toHaveLength(658);
    tickModel(10 + ASSEMBLE_S - 0.01);
    expect(modelState().phase).toBe("assembling");
    tickModel(10 + ASSEMBLE_S);
    expect(modelState()).toMatchObject({ phase: "standing", since: 10 + ASSEMBLE_S, words: "a yellow duck", recipe: duck });
  });

  it("lifts a standing model away for LEAVE_S before the next one assembles", () => {
    stand(duck, "shelf", "duck");
    tickModel(5);
    show(rocket, "ai", "a rocket");
    expect(modelState()).toMatchObject({ phase: "leaving", since: 5, words: "a rocket", recipe: rocket });
    expect(modelState().cells).toHaveLength(428);
    tickModel(5 + LEAVE_S - 0.01);
    expect(modelState().phase).toBe("leaving");
    tickModel(5 + LEAVE_S);
    expect(modelState()).toMatchObject({ phase: "assembling", since: 5 + LEAVE_S });
    tickModel(5 + LEAVE_S + ASSEMBLE_S);
    expect(modelState()).toMatchObject({ phase: "standing", recipe: rocket });
  });

  it("goes through leaving and assembling in one tick when the clock jumps past both", () => {
    stand(duck, "shelf", "duck");
    show(rocket, "ai", "a rocket");
    tickModel(60);
    expect(modelState()).toMatchObject({ phase: "standing", since: LEAVE_S + ASSEMBLE_S, recipe: rocket });
  });

  it("keeps a standing model while thinking, and lifts it away when the new one comes", () => {
    stand(duck, "mine", "my duck");
    think("make it bigger");
    expect(modelState()).toMatchObject({ phase: "thinking", words: "make it bigger", recipe: duck, source: "mine" });
    expect(modelState().cells).toHaveLength(658);
    show(rocket, "ai", "make it bigger");
    expect(modelState().phase).toBe("leaving");
  });

  it("stops thinking back to the standing model and its own words, or to empty when there is none", () => {
    stand(duck, "shelf", "duck");
    think("a red dragon");
    stopThinking();
    expect(modelState()).toMatchObject({ phase: "standing", words: "duck", recipe: duck });
    resetModel();
    think("a red dragon");
    stopThinking();
    expect(modelState()).toMatchObject({ phase: "empty", words: "", recipe: null, cells: [] });
  });

  it("a recipe show() cannot build leaves the board with the standing model's own words, not the failed request's", () => {
    const odd = { ...rocket, parts: null } as unknown as Recipe;
    stand(duck, "shelf", "duck");
    think("a red dragon");
    expect(() => show(odd, "ai", "a red dragon")).toThrow();
    stopThinking();
    expect(modelState()).toMatchObject({ phase: "standing", words: "duck", recipe: duck });
    expect(chalkWords(modelState())).toBe("DUCK");
    // and a stand() that cannot build either changes nothing
    expect(() => stand(odd, "mine", "a red dragon")).toThrow();
    think("a rocket");
    stopThinking();
    expect(modelState().words).toBe("duck");
  });

  it("stands a model at once, with no animation (a reload)", () => {
    stand(rocket, "mine", "a rocket");
    expect(modelState()).toMatchObject({ phase: "standing", words: "a rocket", name: "rocket", source: "mine", recipe: rocket });
    expect(modelState().cells).toHaveLength(428);
    const before = modelState();
    tickModel(100);
    expect(modelState()).toBe(before);
  });

  it("tells its listeners once per change, and not when nothing changed", () => {
    let calls = 0;
    const stop = subscribeModel(() => calls++);
    think("a duck");
    expect(calls).toBe(1);
    show(duck, "ai", "a duck");
    expect(calls).toBe(2);
    tickModel(1);
    expect(calls).toBe(2);
    tickModel(ASSEMBLE_S);
    expect(calls).toBe(3);
    tickModel(ASSEMBLE_S + 1);
    stopThinking(); // not thinking: nothing to stop
    expect(calls).toBe(3);
    stand(rocket, "mine", "a rocket");
    expect(calls).toBe(4);
    stop();
    think("again");
    expect(calls).toBe(4);
  });
});

describe("chalkWords", () => {
  it("is nothing while the plinth is empty, so the board keeps its own lines", () => {
    expect(chalkWords(modelState())).toBeNull();
  });

  it("is the words in capitals while a model is thinking, assembling or standing", () => {
    think("a  yellow duck ");
    expect(chalkWords(modelState())).toBe("A YELLOW DUCK");
    show(duck, "ai", "a yellow duck");
    expect(chalkWords(modelState())).toBe("A YELLOW DUCK");
    tickModel(ASSEMBLE_S);
    expect(modelState().phase).toBe("standing");
    expect(chalkWords(modelState())).toBe("A YELLOW DUCK");
  });

  it("cuts the words to 24 characters, the last an ellipsis", () => {
    think("a lighthouse on a rocky island at night");
    const words = chalkWords(modelState());
    expect(words).toBe("A LIGHTHOUSE ON A ROCKY…");
    expect(words).toHaveLength(24);
    think("x".repeat(24));
    expect(chalkWords(modelState())).toBe("X".repeat(24));
  });
});
