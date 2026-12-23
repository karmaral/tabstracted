/** Opens a group with two tabs, and an ungrouped one, in the current window. */
export async function createTestTabs() {
  const open = (url: string) => browser.tabs.create({ url, active: false });

  const tab1 = await open('https://reddit.com');
  const tab2 = await open('https://chromewebstore.google.com/?hl=en');
  const groupId = await browser.tabs.group({
    tabIds: [tab1.id!, tab2.id!],
  });
  await browser.tabGroups.update(groupId, { color: 'red' });
  await open('https://chromewebstore.google.com/detail/adobe-photoshop/kjchkpkjpiloipaonppkmepcbhcncedo');
}
