import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';

/** Base UI's radio group with no classes of its own: the composition lays out its choices. */
export function RadioGroupRoot(props: RadioGroupPrimitive.Props) {
  return <RadioGroupPrimitive data-slot="radio-group" {...props} />;
}

/** One choice as a native button whose children the composition draws (a segment, a row, a swatch). */
export function RadioButton(
  props: Omit<RadioPrimitive.Root.Props, 'nativeButton' | 'render'>,
) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-group-item"
      nativeButton
      render={<button type="button" />}
      {...props}
    />
  );
}
