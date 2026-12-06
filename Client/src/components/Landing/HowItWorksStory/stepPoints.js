// Hikâyenin dört adımının kaydırma sınırları (0-1 arası ilerleme).
export const STEP_POINTS = [0, 0.24, 0.49, 0.74, 1];

export const stepAt = progress => STEP_POINTS.slice(1, 4).filter(point => progress > point + 0.005).length;
