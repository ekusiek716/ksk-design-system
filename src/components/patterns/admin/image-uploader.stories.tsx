import type { Meta, StoryObj } from "@storybook/react"
import { ImageUploader } from "./image-uploader"

const meta: Meta<typeof ImageUploader> = { title: "Components/Admin/ImageUploader", component: ImageUploader }
export default meta
type Story = StoryObj<typeof ImageUploader>

export const Default: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "削除ボタンは、マウス端末ではホバー / フォーカスで暗幕と一緒に出る。hover できない端末（スマホ・タブレット、" +
          "`@media (hover: none)`）では暗幕を出さず、削除ボタンを右上に常時表示し、押せる範囲を 44px にする。",
      },
    },
  },
  render: () => (
    <ImageUploader
      images={[
        { src: "https://picsum.photos/seed/up1/400/400", alt: "商品画像1" },
        { src: "https://picsum.photos/seed/up2/400/400", alt: "商品画像2" },
        { src: "https://picsum.photos/seed/up3/400/400", alt: "商品画像3" },
      ]}
      onAdd={() => {}}
      onRemove={() => {}}
    />
  ),
}

export const Empty: Story = {
  render: () => <ImageUploader onAdd={() => {}} />,
}
