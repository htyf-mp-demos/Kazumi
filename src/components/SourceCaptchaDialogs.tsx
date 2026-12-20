import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Image, TextInput, View } from 'react-native';
import { SourceRuleDialog, type RuleDialogAction } from './SourceRuleDialog';
import { SourceOutlinedField } from './SourceOutlinedField';
import { MaterialButton } from './MaterialUi';
import { AppIcon } from './AppIcon';
import { FlutterText } from './FlutterText';
import { FlutterLoadingIndicator } from './FlutterLoadingIndicator';
import { useThemeColors } from '@/theme/colors';
import {
  SourceCaptchaImageController,
  type SourceCaptchaImageState,
} from '@/collector/captcha/source-captcha-image';
import type { SourceCaptchaVerificationService } from '@/collector/captcha/source-captcha-service';
import { decodeSourceCaptchaImage } from '@/services/source-captcha-image-decoder';
function VerificationFrame({
  name,
  title,
  description,
  actions = [],
  onClose,
  complete = false,
  children,
}: {
  name: string;
  title: string;
  description?: string;
  actions?: RuleDialogAction[];
  onClose: () => void;
  complete?: boolean;
  children: React.ReactNode;
}) {
  const palette = useThemeColors();
  return (
    <SourceRuleDialog
      variant="verify"
      pluginName={name}
      title={title}
      contentPaddingTop={description === undefined ? 20 : 12}
      actions={actions}
      onClose={complete ? () => {} : onClose}
      maskDismiss={!complete}
    >
      {description === undefined ? null : (
        <FlutterText
          variant="bodyMedium"
          style={{ color: palette.textSecondary, marginBottom: 24 }}
        >
          {description}
        </FlutterText>
      )}
      {children}
      {!actions.length ? <View style={{ height: 24 }} /> : null}
    </SourceRuleDialog>
  );
}
/** Original image-captcha dialog: image decode/load/reload and input lifetimes
 * remain local to the retained root subtree; the flow owns cancellation/cleanup. */
export function SourceCaptchaDialog({
  name,
  service,
  reload,
  submit,
  onClose,
}: {
  name: string;
  service: SourceCaptchaVerificationService;
  reload: () => Promise<void>;
  submit: (code: string) => Promise<void>;
  onClose: () => void;
}) {
  const palette = useThemeColors(),
    input = useRef<TextInput>(null);
  const current = useRef({ reload, submit });
  current.current = { reload, submit };
  const controller = useRef<SourceCaptchaImageController | null>(null);
  const reloadFlight = useRef<{
    service: SourceCaptchaVerificationService;
    promise: Promise<void>;
  } | null>(null);
  const [state, setState] = useState<SourceCaptchaImageState>({
    image: null,
    imageError: null,
    inputError: null,
    value: '',
    submitting: false,
  });
  useLayoutEffect(() => {
    const model = new SourceCaptchaImageController({
      images: service.subscribeImage,
      // React development effect replay rejoins the same initial load instead
      // of creating a second native controller. Explicit later retries remain
      // uncached, just as the original widget's _reload call.
      reload: () => {
        if (reloadFlight.current?.service === service)
          return reloadFlight.current.promise;
        let promise: Promise<void>;
        try {
          promise = Promise.resolve(current.current.reload());
        } catch (error) {
          promise = Promise.reject(error);
        }
        const flight = { service, promise };
        reloadFlight.current = flight;
        const clear = () => {
          if (reloadFlight.current === flight) reloadFlight.current = null;
        };
        promise.then(clear, clear);
        return promise;
      },
      submit: code => current.current.submit(code),
      decode: decodeSourceCaptchaImage,
      focus: () => input.current?.focus(),
      unfocus: () => input.current?.blur(),
    });
    controller.current = model;
    const off = model.subscribe(() => setState(model.snapshot()));
    setState(model.snapshot());
    model.mount();
    return () => {
      off();
      model.dispose();
      if (controller.current === model) controller.current = null;
    };
  }, [service]);
  const [imageWidth, setImageWidth] = useState(0);
  return (
    <VerificationFrame
      name={name}
      title="输入验证码"
      onClose={onClose}
      actions={[
        {
          label: '返回来源',
          kind: 'text',
          minimumWidth: 72,
          minimumHeight: 48,
          onPress: onClose,
        },
        {
          label: state.submitting ? '验证中…' : '验证',
          minimumWidth: 88,
          minimumHeight: 48,
          disabled: state.image === null || state.submitting,
          onPress: () => {
            void controller.current?.submit();
          },
        },
      ]}
    >
      <View
        testID="captcha-image-container"
        onLayout={e =>
          setImageWidth(Math.max(0, e.nativeEvent.layout.width - 32))
        }
        style={{
          minHeight: 128,
          padding: 16,
          borderRadius: 20,
          backgroundColor: palette.surfaceHighest,
          justifyContent: 'center',
        }}
      >
        {state.imageError ? (
          <View style={{ alignItems: 'center' }}>
            <AppIcon
              name="brokenImageOutline"
              size={24}
              color={palette.textSecondary}
            />
            <FlutterText
              variant="bodyMedium"
              style={{ marginTop: 8, textAlign: 'center', color: palette.text }}
            >
              {state.imageError}
            </FlutterText>
            <MaterialButton
              label="重新加载"
              kind="text"
              icon="refresh"
              minimumHeight={48}
              onPress={() => {
                void controller.current?.reload();
              }}
            />
          </View>
        ) : state.image === null || state.submitting ? (
          <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            <FlutterLoadingIndicator
              size={40}
              accessibilityLabel={
                state.submitting ? '正在验证' : '正在加载验证码'
              }
            />
            <FlutterText
              variant="bodyMedium"
              style={{
                marginTop: 12,
                textAlign: 'center',
                color: palette.text,
              }}
            >
              {state.submitting ? '正在等待验证结果…' : '正在加载验证码…'}
            </FlutterText>
          </View>
        ) : (
          <View style={{ alignItems: 'center' }}>
            <View
              style={{
                backgroundColor: '#ffffff',
                borderRadius: 8,
                overflow: 'hidden',
              }}
            >
              <Image
                source={{ uri: state.image.uri }}
                accessibilityLabel="验证码图片"
                resizeMode="contain"
                style={{
                  height: 88,
                  width: Math.min(
                    imageWidth,
                    (88 * state.image.width) / state.image.height,
                  ),
                }}
              />
            </View>
          </View>
        )}
      </View>
      {state.image ? (
        <>
          <View style={{ alignItems: 'flex-end' }}>
            <MaterialButton
              label="换一张"
              kind="text"
              icon="refresh"
              minimumHeight={48}
              disabled={state.submitting}
              onPress={() => {
                void controller.current?.reload();
              }}
            />
          </View>
          <SourceOutlinedField
            fieldId="source-captcha-input"
            value={state.value}
            labelText="验证码"
            hintText=""
            inputRef={input}
            floatingAlways
            filled={false}
            radius={12}
            errorMaxLines={2}
            enabled={!state.submitting}
            errorText={state.inputError}
            onChange={value => controller.current?.change(value)}
            onSubmit={() => {
              void controller.current?.submit();
            }}
          />
        </>
      ) : null}
    </VerificationFrame>
  );
}
export function SourceAutomatedVerifyDialog({
  name,
  onClose,
}: {
  name: string;
  onClose: () => void;
}) {
  return (
    <VerificationFrame
      name={name}
      title="正在验证"
      description="正在等待网站响应，通过后会自动继续检索。"
      onClose={onClose}
      actions={[
        {
          label: '返回来源',
          kind: 'text',
          minimumWidth: 72,
          minimumHeight: 48,
          onPress: onClose,
        },
      ]}
    >
      <View style={{ paddingVertical: 16, alignItems: 'center' }}>
        <FlutterLoadingIndicator size={72} accessibilityLabel="正在验证" />
      </View>
    </VerificationFrame>
  );
}
/** Source3second completion timer. Mask/Back stay blocked until the explicit
 * timer result; replacing/disposal cancels the timer with this retained subtree. */
export function SourceVerificationCompleteDialog({
  name,
  onComplete,
}: {
  name: string;
  onComplete: () => void;
}) {
  const palette = useThemeColors(),
    complete = useRef(onComplete);
  complete.current = onComplete;
  useEffect(() => {
    const timer = setTimeout(() => complete.current(), 3000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <VerificationFrame
      name={name}
      title="验证通过"
      description="即将自动继续检索。"
      complete
      onClose={() => {}}
    >
      <View style={{ alignItems: 'center' }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.primarySoft,
          }}
        >
          <AppIcon name="check" size={32} color={palette.onPrimaryContainer} />
        </View>
      </View>
    </VerificationFrame>
  );
}
