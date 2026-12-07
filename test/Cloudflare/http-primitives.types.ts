import { PortableReq } from "../../src/http/req/portable";
import { PortableRes } from "../../src/http/res/portable";
import { PortableContext } from "../../src/http/ctx/portable";
const req = new PortableReq(new Request("https://example.test/"));
const res = new PortableRes({}, req);
const context = new PortableContext(res);
void context;
