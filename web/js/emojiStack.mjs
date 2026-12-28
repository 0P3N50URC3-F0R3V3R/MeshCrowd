// Puts the bundled emoji family ahead of the generic one in theme font stacks. Applied to the live
// stylesheet only, so saved theme CSS keeps matching the known stacks. Unused unless emojiFallback declares it.
export const withEmojiFallback = (css) => css.replace(/(--(?:chat-)?font-stack:[^;]*), (serif|sans-serif|monospace|cursive);/g, '$1, "Segoe UI Emoji", "MC Emoji", $2;');
