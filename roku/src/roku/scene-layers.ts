// A false projection leaves the original controls, thumb and labels in the native scene.
const nativeScene = () => false;
export const createFocusLayer = () => nativeScene;
export const createClockLayer = () => nativeScene;
export const heroProgressLayer = () => undefined;
export const TransportLayer = () => null;
