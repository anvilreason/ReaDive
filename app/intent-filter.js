// ReaDive smart speech intent filter:
// 1. Only explicit computer-task stop commands pause via voice; casual room words
//    ("算了", "不用了", "等一下") are treated as side-talk so they never interrupt.
// 2. Filters offhand chatter / room conversations BEFORE interrupting a running task,
//    keeping ReaDive continuously monitoring and ready to respond.
// 3. Detects task-resume cues ("继续刚才的", "接着来") for seamless task continuity.

const STOP_RE =
  /^(?:(?:readive|瑞潜)?[，,\s]*(?:停止操作|停止任务|暂停任务|终止任务|别动了|停止执行|stop task|abort task|cancel task))[。！!.,？?]*$/i;

const RESUME_RE =
  /^(?:好[的吧]?[，,\s]*)?(?:继续|继续吧|接着来|接着做|继续刚才(?:的|那个)?(?:任务|操作)?|回到刚才(?:的|那个)?(?:任务)?|刚才那个继续|continue|resume|keep going)[。！!.,？?]*$/i;

// Single-syllable fillers, short acknowledgments, laughter, or casual room replies
// that have zero computer-control intent.
const FILLER_RE =
  /^(?:(?:嗯+|啊+|哦+|呃+|额+|唉+|哎+|哎呀|哈哈+|呵呵+|嘿嘿+|好的|好吧|好嘞|好呀|行|行吧|可以啊|对|对对对|是的|没错|我?知道[了啦]?|明白[了啦]?|没事|没关系|谢谢|谢了|多谢|辛苦[了啦]?|等一下|稍等|马上|来了|拜拜|再见|喂+|你好啊?|吃了吗|我去|卧槽|算了|不用了|停一下|怎么了|啥事啊?|真的假的|是吗|挺好的|不错啊|ok|okay|yeah|yep|nope|uh+|um+|hmm+|thanks|thank you|bye)[，,\s]*){1,3}[。！!.,？?]*$/i;

// Desktop action cues: if present, never classify as side-talk.
const ACTION_CUE_RE =
  /(?:打开|关闭|点击|点一下|双击|右键|滚动|滑动|输入|打字|搜索|搜一下|查找|发送|复制|粘贴|全选|保存|截图|标注|微信|飞书|钉钉|剪映|浏览器|chrome|safari|设置|桌面|下载|文件|窗口|屏幕|网页|表格|文档|代码|深色模式|字幕|返回|刷新|切换|新建|删除|帮我查|帮我写|帮我搜|帮我发|帮我看|帮我点|总结|翻译|readive|瑞潜|open|click|scroll|type|search|press|close|window|screen|tab|copy|paste)/i;

// Clearly addressed to another person in the room (when no desktop action cue exists).
const SIDE_TALK_RE =
  /(?:你先忙|你忙你的|等会儿聊|待会儿聊|放门口|拿快递|拿外卖|外卖到了|点外卖|帮我倒|倒杯水|帮我拿一下|下楼|吃饭去|一起吃饭|今晚吃什么|几点走|等我一下|我马上来|一会儿给你回|一会儿打给你|我接个电话|我在开会|先这样|先挂了|挂了啊|你在哪儿?呢|周末去哪|天气不错|你过来一下)/;

function classifySpeech(raw) {
  const text = String(raw || "").trim();
  if (!text) return { kind: "empty", text: "" };
  const clean = text.replace(/[。！!.,？?\s]+$/u, "").trim();
  if (!clean) return { kind: "empty", text: "" };

  if (STOP_RE.test(clean)) return { kind: "stop", text: clean };
  if (RESUME_RE.test(clean)) {
    return {
      kind: "resume",
      text: clean,
      prompt:
        "用户已回到电脑前，要求无缝继续刚才的任务。请结合之前的对话记忆和最新屏幕画面，直接接着完成剩余步骤。",
    };
  }
  if (ACTION_CUE_RE.test(clean)) return { kind: "command", text: clean };
  if (clean.length <= 1 || FILLER_RE.test(clean) || SIDE_TALK_RE.test(clean)) {
    return { kind: "chatter", text: clean };
  }
  return { kind: "command", text: clean };
}

function isSideTalkReply(text) {
  return /^\s*\[SIDE_TALK\]\s*$/i.test(String(text || ""));
}

module.exports = { classifySpeech, isSideTalkReply };
