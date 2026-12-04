#!/usr/bin/perl
# Runs one command with a time limit, a set TMPDIR and its output in a file, so a caller needs one plain call with literal paths.
# Usage: perl /full/path/timelimit.pl SECONDS TMPDIR OUTFILE COMMAND [ARGS...]
# Output (stdout and stderr) goes to OUTFILE. Prints one line: "exit N" or "timed out after SECONDS s".
# On timeout the command's whole process group is stopped (TERM, then KILL after 5 s).
use strict;
use warnings;
use POSIX qw(setpgid :sys_wait_h);

die "usage: timelimit.pl SECONDS TMPDIR OUTFILE COMMAND [ARGS...]\n" if @ARGV < 4;
my ($secs, $tmp, $out, @cmd) = @ARGV;
die "SECONDS must be a whole number from 1 to 7200\n" unless $secs =~ /^\d+$/ && $secs >= 1 && $secs <= 7200;
die "TMPDIR must be an existing folder\n" unless -d $tmp;

my $pid = fork();
die "fork failed: $!\n" unless defined $pid;
if ($pid == 0) {
    setpgid(0, 0);
    $ENV{TMPDIR} = $tmp;
    open(STDOUT, '>', $out) or die "cannot write $out: $!\n";
    open(STDERR, '>&', \*STDOUT) or die "cannot redirect stderr: $!\n";
    exec { $cmd[0] } @cmd or die "cannot run $cmd[0]: $!\n";
}
my $timed_out = 0;
local $SIG{ALRM} = sub {
    $timed_out = 1;
    kill 'TERM', -$pid;
    sleep 5;
    kill 'KILL', -$pid;
};
alarm $secs;
waitpid($pid, 0);
my $status = $?;
alarm 0;
if ($timed_out) { print "timed out after $secs s\n"; exit 124; }
my $code = $status >> 8;
print "exit $code\n";
exit $code;
