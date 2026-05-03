import { View, type ViewProps } from 'react-native';

import { space } from '../tokens';

interface Props extends ViewProps {
  gap?: keyof typeof space;
  direction?: 'row' | 'column';
  align?: 'stretch' | 'center' | 'flex-start' | 'flex-end';
  justify?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around';
  wrap?: boolean;
}

export function Stack({
  gap = 0,
  direction = 'column',
  align,
  justify,
  wrap,
  style,
  ...rest
}: Props) {
  return (
    <View
      {...rest}
      style={[
        {
          flexDirection: direction,
          gap: space[gap],
          alignItems: align,
          justifyContent: justify,
          flexWrap: wrap ? 'wrap' : 'nowrap',
        },
        style,
      ]}
    />
  );
}
