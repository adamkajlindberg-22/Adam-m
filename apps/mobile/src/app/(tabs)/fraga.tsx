import { Suggestions } from "@/client/answer";
import { Door } from "@/client/door";
import { Talk } from "@/client/talk";
import { useWords } from "@/settings";
import { useMe } from "@/state";

export default function Ask() {
  const { k } = useWords();
  const { person } = useMe();
  return person ? <Talk key={person.id} /> : <Door title={k.ask.title} text={k.ask.closed} below={{ title: k.ask.samples, content: <Suggestions questions={k.ask.starters()} /> }} />;
}
