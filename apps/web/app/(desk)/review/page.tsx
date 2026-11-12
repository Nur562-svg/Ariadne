import { redirect } from "next/navigation";

/** 核页入口已撤。直接打开 /review 的旧地址回到书桌。 */
export default function ReviewPage() {
  redirect("/desk");
}
