import { memberColorChoices } from '@kidlog/shared';
import { Check } from 'lucide-react-native';
import React, { forwardRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, radius, spacing, touch } from '@/theme/tokens';
import { FieldError } from './feedback';
import { Row, Text } from './primitives';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
}

export const TextField = forwardRef<React.ComponentRef<typeof TextInput>, TextFieldProps>(function TextField(
  { label, error, hint, style, multiline, onFocus, onBlur, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <Text variant="smallStrong" color={colors.textMuted}>
          {label}
        </Text>
      ) : null}
      <TextInput
        ref={ref}
        placeholderTextColor={colors.textFaint}
        accessibilityLabel={label}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
        style={[
          styles.input,
          multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: spacing.md },
          focused && { borderColor: colors.sageDeep },
          error ? { borderColor: colors.danger } : null,
          style,
        ]}
      />
      {error ? <FieldError message={error} /> : hint ? <Text variant="small" color={colors.textFaint}>{hint}</Text> : null}
    </View>
  );
});

export function FieldLabel({ children }: { children: string }) {
  return (
    <Text variant="smallStrong" color={colors.textMuted}>
      {children}
    </Text>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <Row gap={spacing.sm} wrap>
      {memberColorChoices.map((c) => {
        const selected = c.value.toLowerCase() === value.toLowerCase();
        return (
          <Pressable
            key={c.value}
            onPress={() => onChange(c.value)}
            accessibilityRole="radio"
            accessibilityLabel={c.name}
            accessibilityState={{ selected }}
            style={[styles.swatch, { backgroundColor: c.value }, selected && styles.swatchSelected]}
          >
            {selected ? <Check size={18} color={colors.text} /> : null}
          </Pressable>
        );
      })}
    </Row>
  );
}

export function SwitchRow({
  label,
  description,
  value,
  onChange,
  icon,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  icon?: ReactNode;
}) {
  return (
    <Row justify="space-between" style={{ minHeight: touch.min }}>
      <Row gap={spacing.md} style={{ flex: 1 }}>
        {icon}
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{label}</Text>
          {description ? (
            <Text variant="small" color={colors.textMuted}>
              {description}
            </Text>
          ) : null}
        </View>
      </Row>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.sage, false: colors.surfaceSunken }}
        thumbColor={colors.surface}
        accessibilityLabel={label}
      />
    </Row>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  swatchSelected: { borderWidth: 2, borderColor: colors.text },
});
