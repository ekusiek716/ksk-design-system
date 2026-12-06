import * as React from "react"
import type { Label as LabelPrimitive } from "radix-ui"
// Importing Slot directly from @radix-ui/react-slot instead of via
// the radix-ui meta-package: webpack's static analysis cannot follow
// `export * as Slot` namespace re-exports, which produced a noisy
// "'Slot'.'Root' is not exported from 'radix-ui'" warning on every
// consuming project's dev build. The direct import has no such issue
// and the runtime behavior is identical.
import { Slot } from "@radix-ui/react-slot"
import {
  Controller,
  FormProvider,
  useFormContext,
  useFormState,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form"

import { cn } from "@/lib/utils"
import { Label } from "@/components/ui/label"
import { FormFieldRequiredContext } from "@/lib/form-field-required-context"

// SSR で useLayoutEffect の警告を出さないため（alert-dialog / sheet と同じ）
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

/**
 * Form — react-hook-form 統合フォームラッパー
 *
 * FormProvider のラッパー。useForm() の戻り値を渡すことで、
 * ネストされた FormField が自動的にフォーム状態にアクセスできる。
 *
 * ### 使用例
 * ```tsx
 * const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) })
 *
 * <Form {...form}>
 *   <form onSubmit={form.handleSubmit(onSubmit)}>
 *     <FormField
 *       control={form.control}
 *       name="email"
 *       render={({ field }) => (
 *         <FormItem>
 *           <FormLabel>メールアドレス</FormLabel>
 *           <FormControl>
 *             <Input placeholder="example@email.com" {...field} />
 *           </FormControl>
 *           <FormMessage />
 *         </FormItem>
 *       )}
 *     />
 *     <Button type="submit">送信</Button>
 *   </form>
 * </Form>
 * ```
 *
 * ### AI 向け使用ルール
 * - react-hook-form + zod での使用を推奨
 * - FormControl でラップしたコンポーネントに自動的に aria-describedby / aria-invalid が付与される
 * - FormMessage はエラー時のみ表示される
 */

const Form = FormProvider

type FormFieldContextValue<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = {
  name: TName
}

const FormFieldContext = React.createContext<FormFieldContextValue>(
  {} as FormFieldContextValue
)

function FormField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({ ...props }: ControllerProps<TFieldValues, TName>) {
  return (
    <FormFieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  )
}

const useFormField = () => {
  const fieldContext = React.useContext(FormFieldContext)
  const itemContext = React.useContext(FormItemContext)
  const { getFieldState } = useFormContext()
  const formState = useFormState({ name: fieldContext.name })
  const fieldState = getFieldState(fieldContext.name, formState)

  if (!fieldContext) {
    throw new Error("useFormField should be used within <FormField>")
  }

  const { id } = itemContext

  return {
    id,
    name: fieldContext.name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    ...fieldState,
  }
}

type FormItemContextValue = {
  id: string
  /**
   * FormLabel の required を FormItem へ知らせる（内部用）。FormLabel と FormControl は兄弟なので、
   * FormItem が受け取り、中の Input / Textarea へ FormFieldRequiredContext で渡す。
   */
  setLabelRequired?: (required: boolean) => void
}

const FormItemContext = React.createContext<FormItemContextValue>(
  {} as FormItemContextValue
)

function FormItem({ className, ...props }: React.ComponentProps<"div">) {
  const id = React.useId()
  // FormLabel required は「*」を aria-hidden で描くだけなので、そのままでは入力欄に必須が伝わらない。
  // 中の Input / Textarea（とそれを描く部品）が aria-required="true" を自分に付ける（patterns の
  // FormField と同じ仕組み。FormFieldRequiredContext の JSDoc）。FormControl の Slot で子へ注入しないのは、
  // Checkbox・Select のトリガー等の button に付くと aria-required を持てない要素になるため。
  // 外側の required が内側へ漏れないよう、required でないときも false を渡す。
  const [labelRequired, setLabelRequired] = React.useState(false)
  const itemContext = React.useMemo(() => ({ id, setLabelRequired }), [id])

  return (
    <FormItemContext.Provider value={itemContext}>
      <FormFieldRequiredContext.Provider value={labelRequired}>
        <div
          data-slot="form-item"
          className={cn("grid gap-2", className)}
          {...props}
        />
      </FormFieldRequiredContext.Provider>
    </FormItemContext.Provider>
  )
}

function FormLabel({
  className,
  required,
  children,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root> & { required?: boolean }) {
  const { error, formItemId } = useFormField()
  const { setLabelRequired } = React.useContext(FormItemContext)

  useIsomorphicLayoutEffect(() => {
    if (!setLabelRequired) return
    setLabelRequired(required === true)
    return () => setLabelRequired(false)
  }, [required, setLabelRequired])

  return (
    <Label
      data-slot="form-label"
      data-error={!!error}
      className={cn(
        "data-[error=true]:text-[var(--Text-Caution)]",
        className
      )}
      htmlFor={formItemId}
      {...props}
    >
      {children}
      {required && (
        <span aria-hidden className="ml-0.5 text-[var(--Text-Caution)]">*</span>
      )}
    </Label>
  )
}

function FormControl({ ...props }: React.ComponentProps<typeof Slot>) {
  const { error, formItemId, formDescriptionId, formMessageId } = useFormField()

  return (
    <Slot
      data-slot="form-control"
      id={formItemId}
      aria-describedby={
        !error
          ? `${formDescriptionId}`
          : `${formDescriptionId} ${formMessageId}`
      }
      aria-invalid={!!error}
      {...props}
    />
  )
}

function FormDescription({ className, ...props }: React.ComponentProps<"p">) {
  const { formDescriptionId } = useFormField()

  return (
    <p
      data-slot="form-description"
      id={formDescriptionId}
      className={cn("typo-body-sm text-[var(--Text-Low-Emphasis)]", className)}
      {...props}
    />
  )
}

function FormMessage({ className, ...props }: React.ComponentProps<"p">) {
  const { error, formMessageId } = useFormField()
  const body = error ? String(error?.message ?? "") : props.children

  if (!body) {
    return null
  }

  return (
    <p
      data-slot="form-message"
      id={formMessageId}
      className={cn("typo-body-sm text-[var(--Text-Caution)]", className)}
      {...props}
    >
      {body}
    </p>
  )
}

export {
  useFormField,
  Form,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
  FormField,
}
