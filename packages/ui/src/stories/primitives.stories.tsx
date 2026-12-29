import {
  Avatar,
  Badge,
  Button,
  Checkbox,
  Dialog,
  Drawer,
  FormField,
  Input,
  Popover,
  RadioGroup,
  Select,
  Skeleton,
  Switch,
  Table,
  Tabs,
  Textarea,
  Toast,
  Tooltip,
} from '../primitives';

export default { title: 'Primitives' };
export const Buttons = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      <Button>Continue</Button>
      <Button variant="secondary">Cancel</Button>
      <Button variant="danger">Confirm refund</Button>
      <Button disabled>Unavailable</Button>
      <Button variant="secondary" disabled>Unavailable secondary action</Button>
      <Button variant="danger" disabled>Unavailable destructive action</Button>
    </div>
  ),
};
export const Inputs = {
  render: () => (
    <div className="space-y-4">
      <FormField id="name" label="Full name" hint="As shown on your record">
        <Input />
      </FormField>
      <FormField id="reason" label="Reason" error="Enter a reason">
        <Textarea />
      </FormField>
      <Input aria-label="Disabled field" disabled />
    </div>
  ),
};
export const Choices = {
  render: () => (
    <div className="space-y-4">
      <label className="flex items-center gap-3">
        <Checkbox /> Consent to share
      </label>
      <label className="flex items-center gap-3">
        <Switch /> Notifications
      </label>
      <RadioGroup.Root aria-label="Contact method" defaultValue="sms" className="space-y-2">
        <label className="flex items-center gap-3">
          <RadioGroup.Item value="sms" /> SMS
        </label>
        <label className="flex items-center gap-3">
          <RadioGroup.Item value="email" /> Email
        </label>
      </RadioGroup.Root>
    </div>
  ),
};
export const SelectMenu = {
  render: () => (
    <Select.Root defaultValue="usd">
      <Select.Trigger aria-label="Currency">
        <Select.Value />
      </Select.Trigger>
      <Select.Content>
        <Select.Item value="usd">USD</Select.Item>
        <Select.Item value="zwg">ZiG</Select.Item>
      </Select.Content>
    </Select.Root>
  ),
};
export const TabPanels = {
  render: () => (
    <Tabs.Root defaultValue="visits">
      <Tabs.List aria-label="Record sections">
        <Tabs.Trigger value="visits">Visits</Tabs.Trigger>
        <Tabs.Trigger value="files">Files</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="visits">Upcoming visit</Tabs.Content>
      <Tabs.Content value="files">Documents</Tabs.Content>
    </Tabs.Root>
  ),
};
export const DialogExample = {
  render: () => (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button>Open dialog</Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Title>Review request</Dialog.Title>
        <Dialog.Description>Check the details before continuing.</Dialog.Description>
        <Dialog.Close asChild>
          <Button className="mt-4">Done</Button>
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Root>
  ),
};
export const DrawerExample = {
  render: () => (
    <Drawer.Root>
      <Drawer.Trigger asChild>
        <Button>Open drawer</Button>
      </Drawer.Trigger>
      <Drawer.Content>
        <Drawer.Title>Visit details</Drawer.Title>
        <Drawer.Description>Review the selected visit.</Drawer.Description>
      </Drawer.Content>
    </Drawer.Root>
  ),
};
export const PopoverExample = {
  render: () => (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button>Show details</Button>
      </Popover.Trigger>
      <Popover.Content>Service details</Popover.Content>
    </Popover.Root>
  ),
};
export const TooltipExample = {
  render: () => (
    <Tooltip.Provider>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <Button>Help</Button>
        </Tooltip.Trigger>
        <Tooltip.Content>Additional guidance</Tooltip.Content>
      </Tooltip.Root>
    </Tooltip.Provider>
  ),
};
export const ToastExample = {
  render: () => (
    <Toast.Provider duration={Infinity}>
      <Toast.Root defaultOpen>
        <Toast.Title>Saved</Toast.Title>
        <Toast.Description>Your changes were saved.</Toast.Description>
      </Toast.Root>
      <Toast.Viewport />
    </Toast.Provider>
  ),
};
export const Display = {
  render: () => (
    <div className="space-y-4">
      <Badge>Pending</Badge>
      <Avatar.Root>
        <Avatar.Fallback>MA</Avatar.Fallback>
      </Avatar.Root>
      <Skeleton className="h-4 w-40" />
      <Table>
        <caption>Visits</caption>
        <thead>
          <tr>
            <th scope="col">Visit</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Follow-up</td>
          </tr>
        </tbody>
      </Table>
    </div>
  ),
};
export const DialogOpen = {
  render: () => (
    <Dialog.Root defaultOpen>
      <Dialog.Trigger asChild>
        <Button>Open dialog</Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Title>Review request</Dialog.Title>
        <Dialog.Description>Check the details before continuing.</Dialog.Description>
      </Dialog.Content>
    </Dialog.Root>
  ),
};
export const DrawerOpen = {
  render: () => (
    <Drawer.Root defaultOpen>
      <Drawer.Trigger asChild>
        <Button>Open drawer</Button>
      </Drawer.Trigger>
      <Drawer.Content>
        <Drawer.Title>Visit details</Drawer.Title>
        <Drawer.Description>Review the selected visit.</Drawer.Description>
      </Drawer.Content>
    </Drawer.Root>
  ),
};
export const SelectOpen = {
  render: () => (
    <Select.Root defaultOpen defaultValue="usd">
      <Select.Trigger aria-label="Currency">
        <Select.Value />
      </Select.Trigger>
      <Select.Content>
        <Select.Item value="usd">USD</Select.Item>
        <Select.Item value="zwg">ZiG</Select.Item>
      </Select.Content>
    </Select.Root>
  ),
};
export const PopoverOpen = {
  render: () => (
    <Popover.Root defaultOpen>
      <Popover.Trigger asChild>
        <Button>Show details</Button>
      </Popover.Trigger>
      <Popover.Content>Service details</Popover.Content>
    </Popover.Root>
  ),
};
