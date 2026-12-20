import { h, type FunctionalComponent, type SVGAttributes } from 'vue';
import { Icon } from '#components';

/**
 * A Hugeicons icon as a component, in place of the lucide icons the AI
 * Elements sources ship with. Class, size and other attributes pass through.
 */
export const hugeicon = (name: string): FunctionalComponent<SVGAttributes> => {
  const component: FunctionalComponent<SVGAttributes> = (_, { attrs }) => {
    // Lucide takes a pixel size as `size` or `width`; Icon takes `size`.
    const { width, height: _height, size, ...rest } = attrs;
    const pixels = size ?? width;
    return h(Icon, {
      ...rest,
      ...(pixels !== undefined ? { size: Number(pixels) } : {}),
      name: `hugeicons:${name}`,
    });
  };
  component.displayName = `Hugeicon(${name})`;
  return component;
};
