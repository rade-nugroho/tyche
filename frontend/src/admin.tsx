// Who uses this server and what they did. Only admins get this page, and the server gives its content to nobody else.
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Selector } from "@astryxdesign/core/Selector";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { proportional, Table, type TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { KeyRound, UserRound } from "lucide-react";
import { deed, detail, nameOf, presence, type Line, type User } from "./deeds.ts";
import { About, useAct, useTreasury } from "./parts.tsx";
import { When } from "./transactions.tsx";
import { api } from "./treasury.ts";

interface Seen { users: User[]; activity: Line[] }
const EVERYONE = "everyone", OTHERS = "others";

export function Admin() {
  const { account } = useTreasury();
  return account.role === "admin" ? <Console /> : <About>Only admins can open this page.</About>;
}

function Console() {
  const [seen, setSeen] = useState<Seen>();
  const load = useCallback(async () => setSeen(await api<Seen>("admin")), []);
  const { act, trouble } = useAct(load);
  const [who, setWho] = useState(EVERYONE);
  const activity = useRef<HTMLElement>(null);
  useEffect(() => {
    void act(async () => {});
    const again = setInterval(() => void load().catch(() => {}), 15_000); // the dashboard says when the server is away
    return () => clearInterval(again);
  }, []);
  if (!seen) return trouble ?? <About>Reading what the server wrote down.</About>;

  const { users } = seen;
  const show = (id: string) => {
    setWho(id);
    activity.current?.scrollIntoView({ block: "start" });
  };
  const lines = seen.activity.filter((line) => who === EVERYONE || (who === OTHERS ? !users.some(({ id }) => id === line.who) : line.who === who));
  return (
    <VStack gap={8}>
      {trouble}
      <section>
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={2}>Users</Heading>
            <About>
              Everyone with an account on this server, and the owner's key. {howMany(users)} Invite, remove or change
              people in <Link href="#agent/access" hasUnderline>Agent & rules</Link>.
            </About>
          </VStack>
          <Users list={users} onShow={show} />
        </VStack>
      </section>
      <section ref={activity} className="under-bar">
        <VStack gap={4}>
          <HStack justify="between" align="end" gap={3} wrap="wrap">
            <VStack gap={1}>
              <Heading level={2}>Activity</Heading>
              <About>Sign-ins and changes, newest first. Looking at a page is not written down.</About>
            </VStack>
            <Selector
              label="Show"
              value={who}
              onChange={(next) => setWho(next!)}
              options={[{ value: EVERYONE, label: "Everyone" }, ...users.map(({ id }) => ({ value: id, label: nameOf(id, users) })), { value: OTHERS, label: "Anyone else" }]}
            />
          </HStack>
          {lines.length ? <Activity list={lines.slice(0, 100)} users={users} />
            : <EmptyState title="Nothing here" description="The server wrote down nothing about this." isCompact />}
          {lines.length > 100 && <About>The newest 100 of {lines.length}.</About>}
        </VStack>
      </section>
    </VStack>
  );
}
const howMany = (users: User[]) => {
  const active = users.filter((one) => presence(one)[0] === "Active now").length;
  return active === 1 ? "One is active now." : `${active || "Nobody"} ${active ? "are" : "is"} active now.`;
};

const Name = ({ of: one }: { of: User }) => (
  <div className="what">
    <span className="bubble"><Icon icon={one.id === "owner key" ? KeyRound : UserRound} size="sm" /></span>
    <div>
      <Text weight="medium" display="block">{nameOf(one.id, [one])}{one.isYou && " (you)"}</Text>
      <Text type="supporting" color="secondary" display="block">
        {one.id === "owner key" ? "Signs in with the owner's key" : one.role === "admin" ? "Admin" : one.role ? "Viewer" : "No role yet"}
      </Text>
    </div>
  </div>
);
function Presence({ of: one }: { of: User }) {
  const [words, look] = presence(one);
  return (
    <VStack gap={0}>
      <HStack gap={2} align="center">
        <span aria-hidden="true"><StatusDot variant={look} label="" /></span>
        <Text>{words}</Text>
      </HStack>
      {one.sessions > 1 && <Text type="supporting" color="secondary">{one.sessions} open sessions</Text>}
    </VStack>
  );
}
const Moment = ({ at }: { at: string | null }) => (at ? <When at={Date.parse(at)} /> : <Text color="secondary">Not known</Text>);

function Users({ list, onShow }: { list: User[]; onShow: (id: string) => void }) {
  const button = (one: User) => <Button label="Activity" size="sm" aria-label={`Activity of ${nameOf(one.id, [one])}`} onClick={() => onShow(one.id)} />;
  const columns: TableColumn<User>[] = [
    { key: "name", header: "User", width: proportional(2.2), renderCell: (one) => <Name of={one} /> },
    { key: "sessions", header: "Now", width: proportional(1.2), renderCell: (one) => <Presence of={one} /> },
    { key: "seen", header: "Last active", renderCell: (one) => <Moment at={one.seen} /> },
    { key: "signedIn", header: "Last sign-in", renderCell: (one) => <Moment at={one.signedIn} /> },
    { key: "id", header: "", renderCell: button },
  ];
  return (
    <>
      <div className="wide"><Table data={list} columns={columns} idKey="id" /></div>
      <div className="narrow">
        <List hasDividers edge="flush">
          {list.map((one) => (
            <ListItem
              key={one.id}
              align="start"
              label={<Name of={one} />}
              description={<VStack gap={2} hAlign="start"><Presence of={one} />{button(one)}</VStack>}
              endContent={<Moment at={one.seen} />}
            />
          ))}
        </List>
      </div>
    </>
  );
}

function Activity({ list, users }: { list: Line[]; users: User[] }) {
  const What = ({ of: line }: { of: Line }) => (
    <VStack gap={0.5}>
      <HStack gap={2} align="center" wrap="wrap">
        <Text weight="medium">{deed(line)}</Text>
        {line.failed && <Badge variant="error" label="Refused" />}
      </HStack>
      {detail(line, users) && <Text type="supporting" color="secondary" className="address">{detail(line, users)}</Text>}
    </VStack>
  );
  const rows = list.map((line, i) => ({ ...line, key: `${line.at} ${i}` }));
  const columns: TableColumn<(typeof rows)[number]>[] = [
    { key: "did", header: "What", width: proportional(2.4), renderCell: (line) => <What of={line} /> },
    { key: "who", header: "Who", width: proportional(1.4), renderCell: (line) => <Text>{nameOf(line.who, users)}</Text> },
    { key: "at", header: "Time", renderCell: (line) => <When at={Date.parse(line.at)} /> },
  ];
  return (
    <>
      <div className="wide"><Table data={rows} columns={columns} idKey="key" /></div>
      <div className="narrow">
        <List hasDividers edge="flush">
          {rows.map((line) => (
            <ListItem key={line.key} align="start" label={<What of={line} />} description={nameOf(line.who, users)} endContent={<When at={Date.parse(line.at)} />} />
          ))}
        </List>
      </div>
    </>
  );
}
