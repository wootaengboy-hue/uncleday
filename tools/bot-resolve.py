"""봇이 올리다가 index.html 이 충돌했을 때: 자동 구간(<!--ud-xxx-->…<!--/ud-xxx-->)은 봇 값, 나머지는 먼저 올라온 쪽(손으로 고친 것)을 써요.
git rebase 중에 :1(공통 조상) :2(먼저 올라온 main) :3(봇 커밋) 을 읽어요.
봇이 자동 구간 밖을 바꿨다면 자동으로 풀지 않고 실패(종료 코드 1)해요."""
import re, subprocess, sys

SEC = re.compile(r"<!--ud-(\w+)-->.*?<!--/ud-\1-->", re.S)


def stage(n):
    r = subprocess.run(["git", "show", ":%d:index.html" % n], capture_output=True)
    if r.returncode:
        sys.exit("index.html 의 %d번 단계를 읽지 못했어요" % n)
    return r.stdout.decode("utf-8")


def secs(t):
    return {m.group(1): m.group(0) for m in SEC.finditer(t)}


def main():
    base, up, bot = stage(1), stage(2), stage(3)
    if SEC.sub("", bot) != SEC.sub("", base):
        sys.exit("봇이 자동 구간 밖의 index.html 도 바꿨어요 · 자동으로 풀 수 없어요")
    bs, us = secs(bot), secs(up)
    if not bs or set(bs) - set(us):
        sys.exit("자동 구간이 먼저 올라온 index.html 에 없어요: " + ",".join(sorted(set(bs) - set(us))))
    out = SEC.sub(lambda m: bs.get(m.group(1), m.group(0)), up)
    open("index.html", "wb").write(out.encode("utf-8"))
    print("index.html 자동 구간 %d개는 봇 값 · 나머지는 먼저 올라온 쪽으로 풀었어요" % len(bs))


main()
