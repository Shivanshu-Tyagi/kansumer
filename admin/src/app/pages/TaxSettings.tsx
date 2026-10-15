import { SortHead, useSort } from '../components/SortHeader';
import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { fetchTaxRules, addTaxRuleThunk, deleteTaxRuleThunk } from '../store/slices/taxSlice';
import { Plus, Trash2, Gavel, Loader2, Globe, Percent } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';

export function TaxSettings() {
  const dispatch = useDispatch<AppDispatch>();
  const { taxRules, loading } = useSelector((state: RootState) => state.tax);
  const ruleSort = useSort(taxRules, {
    name: (r: any) => r.name,
    type: (r: any) => r.type,
    rate: (r: any) => r.rate,
    region: (r: any) => r.region || '',
    applicable: (r: any) => r.applicableOn || '',
  }, { rate: 'desc' });
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    type: 'VAT' as 'VAT' | 'GST' | 'Sales Tax',
    rate: '',
    region: '',
    applicableOn: '',
  });

  useEffect(() => {
    dispatch(fetchTaxRules());
  }, [dispatch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newTaxRule = {
      name: formData.name,
      type: formData.type,
      rate: parseFloat(formData.rate),
      region: formData.region,
      applicableOn: formData.applicableOn,
    };
    await dispatch(addTaxRuleThunk(newTaxRule));
    setIsDialogOpen(false);
    setFormData({ name: '', type: 'VAT', rate: '', region: '', applicableOn: '' });
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Delete this tax rule?')) {
        dispatch(deleteTaxRuleThunk(id));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Tax Settings</h1>
          <p className="text-sm text-gray-500 mt-1">Maintain a register of tax rules. These are reference records only — they are not yet applied to customer orders at checkout.</p>
        </div>
        <Button onClick={() => setIsDialogOpen(true)} className="flex items-center gap-2">
          <Plus className="h-4 w-4" />
          Add Tax Rule
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
              { label: 'Active Rules', value: taxRules.length, icon: Gavel, color: 'text-gray-900', bg: 'bg-gray-100' },
              { label: 'Avg Rate', value: `${(taxRules.reduce((a, b) => a + b.rate, 0) / (taxRules.length || 1)).toFixed(1)}%`, icon: Percent, color: 'text-blue-700', bg: 'bg-blue-100' },
          ].map(stat => (
            <Card key={stat.label} className="border-gray-200 shadow-sm">
              <CardContent className="p-4 flex items-center gap-4">
                <div className={`h-10 w-10 ${stat.bg} ${stat.color} rounded-lg flex items-center justify-center`}>
                  <stat.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{stat.label}</p>
                  <p className={`text-xl font-bold tracking-tight ${stat.color}`}>{stat.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
      </div>

      <Card className="gap-0 border-gray-200 shadow-sm overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Globe className="h-4 w-4 text-blue-600" />
              Tax Rule Registry
            </CardTitle>
            {loading && (
              <div className="flex items-center gap-2 text-blue-600 text-sm font-medium">
                <Loader2 className="h-4 w-4 animate-spin" />
                Syncing...
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/50 hover:bg-gray-50/50 border-gray-100">
                  <SortHead label="Rule Name" sortKey="name" sort={ruleSort.sort} onSort={ruleSort.toggle} className="py-4 pl-6 font-semibold" />
                  <SortHead label="Type" sortKey="type" sort={ruleSort.sort} onSort={ruleSort.toggle} className="font-semibold" />
                  <SortHead label="Rate %" sortKey="rate" sort={ruleSort.sort} onSort={ruleSort.toggle} className="font-semibold" align="right" />
                  <SortHead label="Region" sortKey="region" sort={ruleSort.sort} onSort={ruleSort.toggle} className="font-semibold" />
                  <SortHead label="Applicability" sortKey="applicable" sort={ruleSort.sort} onSort={ruleSort.toggle} className="font-semibold" />
                  <TableHead className="font-semibold text-right pr-6">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ruleSort.rows.map((rule) => (
                  <TableRow key={rule._id} className="hover:bg-gray-50/50 transition-colors border-gray-100">
                    <TableCell className="font-semibold text-gray-900 py-4 pl-6 uppercase tracking-tight">{rule.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="rounded-full border-gray-200 text-gray-600 font-bold text-[10px] uppercase">
                        {rule.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-bold text-right text-gray-900 pr-10">{rule.rate}%</TableCell>
                    <TableCell className="text-sm font-medium text-gray-500 uppercase tracking-tight">{rule.region}</TableCell>
                    <TableCell className="text-xs text-gray-500 font-medium italic">"{rule.applicableOn}"</TableCell>
                    <TableCell className="text-right pr-6">
                      <Button 
                        variant="outline" 
                        size="icon" 
                        onClick={() => handleDelete(rule._id)} 
                        className="h-8 w-8 text-gray-500 border-gray-200 hover:bg-red-50 hover:text-red-600 hover:border-red-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {taxRules.length === 0 && !loading && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center">
                      <Gavel className="h-8 w-8 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500 font-medium">No tax rules defined.</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add New Tax Rule</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="rule-name">Rule Name</Label>
              <Input
                id="rule-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. UK Standard VAT"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="tax-type">Tax Type</Label>
                  <Select
                    value={formData.type}
                    onValueChange={(value: 'VAT' | 'GST' | 'Sales Tax') =>
                      setFormData({ ...formData, type: value })
                    }
                  >
                    <SelectTrigger id="tax-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="VAT">VAT</SelectItem>
                      <SelectItem value="GST">GST</SelectItem>
                      <SelectItem value="Sales Tax">Sales Tax</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tax-rate">Rate (%)</Label>
                  <Input
                    id="tax-rate"
                    type="number"
                    step="0.01"
                    value={formData.rate}
                    onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
                    placeholder="e.g. 20"
                    required
                  />
                </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="tax-region">Region / Jurisdiction</Label>
              <Input
                id="tax-region"
                value={formData.region}
                onChange={(e) => setFormData({ ...formData, region: e.target.value })}
                placeholder="e.g. European Union"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tax-applicable">Applicable On</Label>
              <Input
                id="tax-applicable"
                value={formData.applicableOn}
                onChange={(e) => setFormData({ ...formData, applicableOn: e.target.value })}
                placeholder="e.g. All Products"
                required
              />
            </div>
            <DialogFooter className="pt-4 gap-2 sm:gap-0">
              <Button type="button" variant="ghost" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Rule</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
